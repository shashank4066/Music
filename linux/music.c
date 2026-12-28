/*
 * Music for Linux: a native GTK 3 and GStreamer local playback alongside the WebKitGTK music catalog. A tiny loopback-only HTTP server serves the bundled docs/ folder, so the page runs
 * with a normal http origin: YouTube's official embedded player gets a proper Referer, the
 * public keyless search mirrors answer with normal CORS, and localStorage works as expected.
 *
 * Build: gcc -O2 -o Music linux/music.c $(pkg-config --cflags --libs gtk+-3.0 gstreamer-1.0 webkit2gtk-4.1) -pthread
 */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <gtk/gtk.h>
#include <gst/gst.h>
#include <limits.h>
#include <netinet/in.h>
#include <pthread.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>
#include <webkit2/webkit2.h>

static char docs_dir[PATH_MAX];

static const char *mime_for(const char *path) {
  const char *dot = strrchr(path, '.');
  if (!dot) return "application/octet-stream";
  if (!strcasecmp(dot, ".html")) return "text/html; charset=utf-8";
  if (!strcasecmp(dot, ".js")) return "text/javascript; charset=utf-8";
  if (!strcasecmp(dot, ".css")) return "text/css; charset=utf-8";
  if (!strcasecmp(dot, ".webmanifest")) return "application/manifest+json";
  if (!strcasecmp(dot, ".webp")) return "image/webp";
  if (!strcasecmp(dot, ".png")) return "image/png";
  if (!strcasecmp(dot, ".woff2")) return "font/woff2";
  if (!strcasecmp(dot, ".mp3")) return "audio/mpeg";
  if (!strcasecmp(dot, ".txt")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

static void send_all(int fd, const char *data, size_t len) {
  while (len > 0) {
    ssize_t n = send(fd, data, len, 0);
    if (n <= 0) break;
    data += n;
    len -= (size_t)n;
  }
}

static void respond(int fd, int code, const char *reason, const char *type,
                    const char *body, size_t len, int head_only) {
  char head[512];
  int n = snprintf(head, sizeof head,
                   "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %zu\r\n"
                   "Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"
                   "Connection: close\r\n\r\n",
                   code, reason, type, len);
  if (n > 0) send_all(fd, head, (size_t)n);
  if (!head_only && len > 0) send_all(fd, body, len);
}

static int hexval(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  return -1;
}

static void serve_client(int fd) {
  char buf[8192];
  ssize_t got = recv(fd, buf, sizeof buf - 1, 0);
  if (got <= 0) return;
  buf[got] = 0;

  char method[16] = {0}, target[2048] = {0};
  if (sscanf(buf, "%15s %2047s", method, target) != 2) {
    respond(fd, 400, "Bad Request", "text/plain", "bad request", 11, 0);
    return;
  }
  int head_only = strcmp(method, "HEAD") == 0;
  if (strcmp(method, "GET") != 0 && !head_only) {
    respond(fd, 405, "Method Not Allowed", "text/plain", "method not allowed", 18, 0);
    return;
  }

  char *q = strchr(target, '?');
  if (q) *q = 0;
  char path[2048];
  size_t j = 0;
  for (size_t i = 0; target[i] && j + 1 < sizeof path; i++) {
    char c = target[i];
    if (c == '%') {
      if (!target[i + 1] || !target[i + 2]) break;
      int hi = hexval(target[i + 1]), lo = hexval(target[i + 2]);
      if (hi < 0 || lo < 0) {
        respond(fd, 400, "Bad Request", "text/plain", "bad request", 11, 0);
        return;
      }
      c = (char)((hi << 4) | lo);
      if (c == 0) break;
      i += 2;
    }
    path[j++] = c;
  }
  path[j] = 0;
  if (path[0] != '/') {
    respond(fd, 400, "Bad Request", "text/plain", "bad request", 11, 0);
    return;
  }
  if (strstr(path, "..") || strchr(path, '\\')) {
    respond(fd, 403, "Forbidden", "text/plain", "forbidden", 9, 0);
    return;
  }
  if (strcmp(path, "/") == 0) snprintf(path, sizeof path, "/index.html");
  // No backend is bundled with the desktop app: it uses direct keyless search instead.
  if (strncmp(path, "/api/", 5) == 0) {
    respond(fd, 404, "Not Found", "text/plain", "not found", 9, head_only);
    return;
  }

  char file[PATH_MAX];
  int n = snprintf(file, sizeof file, "%s%s", docs_dir, path);
  if (n < 0 || (size_t)n >= sizeof file) {
    respond(fd, 400, "Bad Request", "text/plain", "bad request", 11, 0);
    return;
  }
  struct stat st;
  if (stat(file, &st) != 0 || !S_ISREG(st.st_mode)) {
    respond(fd, 404, "Not Found", "text/plain", "not found", 9, head_only);
    return;
  }
  FILE *fp = fopen(file, "rb");
  if (!fp) {
    respond(fd, 403, "Forbidden", "text/plain", "forbidden", 9, 0);
    return;
  }
  size_t len = (size_t)st.st_size;
  char *body = (char *)malloc(len ? len : 1);
  if (!body || (len && fread(body, 1, len, fp) != len)) {
    free(body);
    fclose(fp);
    respond(fd, 500, "Internal Server Error", "text/plain", "error", 5, 0);
    return;
  }
  fclose(fp);
  respond(fd, 200, "OK", mime_for(file), body, len, head_only);
  free(body);
}

static void *accept_loop(void *arg) {
  int srv = GPOINTER_TO_INT(arg);
  for (;;) {
    int fd = accept(srv, NULL, NULL);
    if (fd < 0) {
      if (errno == EINTR) continue;
      break;
    }
    serve_client(fd);
    close(fd);
  }
  return NULL;
}

static int open_listener(int *port_out) {
  // A stable loopback port keeps the page origin (and with it localStorage, IndexedDB and the
  // service-worker cache) the same across launches. Nearby ports are tried if it is taken.
  for (int port = 47821; port <= 47840; port++) {
    int srv = socket(AF_INET, SOCK_STREAM, 0);
    if (srv < 0) return -1;
    int yes = 1;
    setsockopt(srv, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof addr);
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons((uint16_t)port);
    if (bind(srv, (struct sockaddr *)&addr, sizeof addr) != 0 || listen(srv, 64) != 0) {
      close(srv);
      continue;
    }
    *port_out = port;
    return srv;
  }
  return -1;
}

static gboolean on_decide_policy(WebKitWebView *view, WebKitPolicyDecision *decision,
                                 WebKitPolicyDecisionType type, gpointer data) {
  (void)view;
  GtkWindow *window = GTK_WINDOW(data);
  if (type != WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION &&
      type != WEBKIT_POLICY_DECISION_TYPE_NEW_WINDOW_ACTION)
    return FALSE;
  WebKitNavigationAction *action =
      webkit_navigation_policy_decision_get_navigation_action(WEBKIT_NAVIGATION_POLICY_DECISION(decision));
  WebKitURIRequest *req = webkit_navigation_action_get_request(action);
  const char *uri = req ? webkit_uri_request_get_uri(req) : NULL;
  if (!uri) return FALSE;
  if (g_str_has_prefix(uri, "http://127.0.0.1:") || g_str_has_prefix(uri, "about:") ||
      g_str_has_prefix(uri, "blob:") || g_str_has_prefix(uri, "data:"))
    return FALSE;
  // YouTube's official embedded player runs in iframes on youtube.com / youtube-nocookie.com.
  if (g_str_has_prefix(uri, "https://www.youtube.com/") ||
      g_str_has_prefix(uri, "https://www.youtube-nocookie.com/") ||
      g_str_has_prefix(uri, "https://www.youtube.com?") ||
      g_str_has_prefix(uri, "https://accounts.youtube.com/"))
    return FALSE;
  // Everything else that tries to navigate away opens in the system browser.
  if (g_str_has_prefix(uri, "https://") || g_str_has_prefix(uri, "http://"))
    gtk_show_uri_on_window(window, uri, GDK_CURRENT_TIME, NULL);
  webkit_policy_decision_ignore(decision);
  return TRUE;
}

static WebKitWebView *on_create(WebKitWebView *view, WebKitNavigationAction *action, gpointer data) {
  (void)view;
  GtkWindow *window = GTK_WINDOW(data);
  WebKitURIRequest *req = webkit_navigation_action_get_request(action);
  const char *uri = req ? webkit_uri_request_get_uri(req) : NULL;
  if (uri && (g_str_has_prefix(uri, "https://") || g_str_has_prefix(uri, "http://")))
    gtk_show_uri_on_window(window, uri, GDK_CURRENT_TIME, NULL);
  return NULL;
}

static void copy_docs(const char *dir) {
  const char *env = g_getenv("MUSIC_DOCS_DIR");
  if (env && env[0]) {
    snprintf(docs_dir, sizeof docs_dir, "%s", env);
    return;
  }
  char exe[PATH_MAX];
  ssize_t n = readlink("/proc/self/exe", exe, sizeof exe - 1);
  if (n > 0) {
    exe[n] = 0;
    char *slash = strrchr(exe, '/');
    if (slash) {
      *slash = 0;
      snprintf(docs_dir, sizeof docs_dir, "%s/docs", exe);
      if (g_file_test(docs_dir, G_FILE_TEST_IS_DIR)) return;
    }
  }
  if (g_file_test("/usr/share/music/docs/index.html", G_FILE_TEST_EXISTS)) {
    snprintf(docs_dir, sizeof docs_dir, "%s", "/usr/share/music/docs");
    return;
  }
  snprintf(docs_dir, sizeof docs_dir, "%s", dir);
}

// Local files use a native GTK queue and GStreamer, independent of the web view.
typedef struct {
  GstElement *pipeline;
  GtkWidget *list, *toggle, *position, *status, *clock, *art, *artist;
  GdkPixbuf *cover, *fallback;
  GPtrArray *paths;
  gint current;
  gboolean playing;
  guint watch, timer;
} LocalPlayer;

// Render from the original cover on each resize instead of enlarging a list thumbnail.
static gboolean draw_cover(GtkWidget *widget, cairo_t *cr, gpointer data) {
  LocalPlayer *p = data;
  GdkPixbuf *image = p->cover ? p->cover : p->fallback;
  if (!image) return FALSE;
  double w = gtk_widget_get_allocated_width(widget), h = gtk_widget_get_allocated_height(widget);
  double iw = gdk_pixbuf_get_width(image), ih = gdk_pixbuf_get_height(image);
  double scale = MIN(w/iw, h/ih);
  if (!p->cover) scale = MIN(scale, 0.55);
  if (scale <= 0) return FALSE;
  cairo_save(cr);
  cairo_translate(cr, (w - iw*scale)/2, (h - ih*scale)/2);
  cairo_scale(cr, scale, scale);
  gdk_cairo_set_source_pixbuf(cr, image, 0, 0);
  cairo_pattern_set_filter(cairo_get_source(cr), CAIRO_FILTER_BEST);
  cairo_paint(cr);
  cairo_restore(cr);
  return TRUE;
}

static void read_tags(LocalPlayer *p, GstTagList *tags) {
  gchar *title = NULL, *artist = NULL;
  if (gst_tag_list_get_string(tags, GST_TAG_TITLE, &title))
    gtk_label_set_text(GTK_LABEL(p->status), title);
  if (gst_tag_list_get_string(tags, GST_TAG_ARTIST, &artist))
    gtk_label_set_text(GTK_LABEL(p->artist), artist);
  g_free(title);
  g_free(artist);
  GstSample *sample = NULL;
  if (!gst_tag_list_get_sample(tags, GST_TAG_IMAGE, &sample) &&
      !gst_tag_list_get_sample(tags, GST_TAG_PREVIEW_IMAGE, &sample)) return;
  GstBuffer *buffer = gst_sample_get_buffer(sample);
  GstMapInfo map;
  if (buffer && gst_buffer_get_size(buffer) <= 24 * 1024 * 1024 && gst_buffer_map(buffer, &map, GST_MAP_READ)) {
    GInputStream *stream = g_memory_input_stream_new_from_data(map.data, map.size, NULL);
    GdkPixbuf *image = gdk_pixbuf_new_from_stream_at_scale(stream, 1400, 1400, TRUE, NULL, NULL);
    if (image) {
      g_set_object(&p->cover, image);
      g_object_unref(image);
      gtk_widget_queue_draw(p->art);
    }
    g_object_unref(stream);
    gst_buffer_unmap(buffer, &map);
  }
  gst_sample_unref(sample);
}

static void set_playing(LocalPlayer *p, gboolean play) {
  if (p->current < 0) return;
  gst_element_set_state(p->pipeline, play ? GST_STATE_PLAYING : GST_STATE_PAUSED);
  p->playing = play;
  gtk_button_set_label(GTK_BUTTON(p->toggle), play ? "Pause" : "Play");
}

static void play_file(LocalPlayer *p, gint index) {
  if (index < 0 || index >= (gint)p->paths->len) return;
  const char *path = g_ptr_array_index(p->paths, index);
  gchar *uri = gst_filename_to_uri(path, NULL);
  if (!uri) return;
  gst_element_set_state(p->pipeline, GST_STATE_NULL);
  g_object_set(p->pipeline, "uri", uri, NULL);
  g_free(uri);
  p->current = index;
  g_clear_object(&p->cover);
  gtk_widget_queue_draw(p->art);
  gtk_label_set_text(GTK_LABEL(p->artist), "Local file");
  GtkListBoxRow *row = gtk_list_box_get_row_at_index(GTK_LIST_BOX(p->list), index);
  gtk_list_box_select_row(GTK_LIST_BOX(p->list), row);
  gchar *title = g_filename_display_basename(path);
  gtk_label_set_text(GTK_LABEL(p->status), title);
  g_free(title);
  set_playing(p, TRUE);
}

static gboolean on_bus(GstBus *bus, GstMessage *message, gpointer data) {
  (void)bus;
  LocalPlayer *p = data;
  if (GST_MESSAGE_TYPE(message) == GST_MESSAGE_TAG && p->current >= 0) {
    GstTagList *tags = NULL;
    gst_message_parse_tag(message, &tags);
    if (tags) { read_tags(p, tags); gst_tag_list_unref(tags); }
  } else if (GST_MESSAGE_TYPE(message) == GST_MESSAGE_EOS) {
    if (p->current + 1 < (gint)p->paths->len) play_file(p, p->current + 1);
    else {
      set_playing(p, FALSE);
      gst_element_seek_simple(p->pipeline, GST_FORMAT_TIME, GST_SEEK_FLAG_FLUSH, 0);
    }
  } else if (GST_MESSAGE_TYPE(message) == GST_MESSAGE_ERROR) {
    GError *err = NULL;
    gst_message_parse_error(message, &err, NULL);
    gtk_label_set_text(GTK_LABEL(p->status), err->message);
    g_error_free(err);
    gst_element_set_state(p->pipeline, GST_STATE_NULL);
    p->current = -1;
    p->playing = FALSE;
    gtk_button_set_label(GTK_BUTTON(p->toggle), "Play");
  }
  return G_SOURCE_CONTINUE;
}

static gboolean refresh_time(gpointer data) {
  LocalPlayer *p = data;
  gint64 now, total;
  if (p->current >= 0 && gst_element_query_duration(p->pipeline, GST_FORMAT_TIME, &total) &&
      total > 0 && gst_element_query_position(p->pipeline, GST_FORMAT_TIME, &now)) {
    gtk_range_set_value(GTK_RANGE(p->position), 100.0 * now / total);
    int n = now / GST_SECOND, t = total / GST_SECOND;
    gchar *text = g_strdup_printf("%d:%02d / %d:%02d", n/60, n%60, t/60, t%60);
    gtk_label_set_text(GTK_LABEL(p->clock), text);
    g_free(text);
  }
  return G_SOURCE_CONTINUE;
}

static gboolean seek_file(GtkRange *range, GtkScrollType type, gdouble value, gpointer data) {
  (void)range; (void)type;
  LocalPlayer *p = data;
  gint64 total;
  if (gst_element_query_duration(p->pipeline, GST_FORMAT_TIME, &total) && total > 0)
    gst_element_seek_simple(p->pipeline, GST_FORMAT_TIME, GST_SEEK_FLAG_FLUSH, (gint64)(total * CLAMP(value, 0, 100) / 100.0));
  return FALSE;
}

static void volume_changed(GtkRange *range, gpointer data) {
  LocalPlayer *p = data;
  g_object_set(p->pipeline, "volume", gtk_range_get_value(range), NULL);
}

static void activate_file(GtkListBox *box, GtkListBoxRow *row, gpointer data) {
  (void)box;
  play_file(data, gtk_list_box_row_get_index(row));
}

static void open_files(GtkButton *button, gpointer data) {
  LocalPlayer *p = data;
  GtkWidget *dialog = gtk_file_chooser_dialog_new("Add audio files",
      GTK_WINDOW(gtk_widget_get_toplevel(GTK_WIDGET(button))), GTK_FILE_CHOOSER_ACTION_OPEN,
      "Cancel", GTK_RESPONSE_CANCEL, "Add", GTK_RESPONSE_ACCEPT, NULL);
  GtkFileChooser *chooser = GTK_FILE_CHOOSER(dialog);
  gtk_file_chooser_set_select_multiple(chooser, TRUE);
  GtkFileFilter *filter = gtk_file_filter_new();
  gtk_file_filter_set_name(filter, "Audio files");
  gtk_file_filter_add_mime_type(filter, "audio/*");
  gtk_file_chooser_add_filter(chooser, filter);
  if (gtk_dialog_run(GTK_DIALOG(dialog)) == GTK_RESPONSE_ACCEPT) {
    GSList *files = gtk_file_chooser_get_filenames(chooser);
    guint first = p->paths->len;
    for (GSList *it = files; it; it = it->next) {
      g_ptr_array_add(p->paths, it->data);
      gchar *name = g_filename_display_basename(it->data);
      GtkWidget *label = gtk_label_new(name);
      g_free(name);
      gtk_label_set_xalign(GTK_LABEL(label), 0);
      gtk_label_set_ellipsize(GTK_LABEL(label), PANGO_ELLIPSIZE_END);
      gtk_widget_set_margin_start(label, 14);
      gtk_widget_set_size_request(label, -1, 42);
      gtk_list_box_insert(GTK_LIST_BOX(p->list), label, -1);
    }
    g_slist_free(files);
    gtk_widget_show_all(p->list);
    if (!p->playing) play_file(p, first);
  }
  gtk_widget_destroy(dialog);
}
static void toggle_file(GtkButton *button, gpointer data) {
  LocalPlayer *p = data;
  if (!p->paths->len) open_files(button, p);
  else if (p->current < 0) play_file(p, 0);
  else set_playing(p, !p->playing);
}
static void prev_file(GtkButton *button, gpointer data) {
  (void)button;
  LocalPlayer *p = data;
  play_file(p, MAX(0, p->current - 1));
}
static void next_file(GtkButton *button, gpointer data) {
  (void)button;
  LocalPlayer *p = data;
  play_file(p, p->current + 1);
}

static GtkWidget *add_button(GtkWidget *bar, const char *label, GCallback clicked, LocalPlayer *p) {
  GtkWidget *b = gtk_button_new_with_label(label);
  gtk_style_context_add_class(gtk_widget_get_style_context(b), "music-control");
  g_signal_connect(b, "clicked", clicked, p);
  gtk_box_pack_start(GTK_BOX(bar), b, FALSE, FALSE, 0);
  return b;
}

static GtkWidget *local_view(LocalPlayer *p) {
  GtkWidget *box = gtk_box_new(GTK_ORIENTATION_VERTICAL, 16);
  gtk_container_set_border_width(GTK_CONTAINER(box), 24);
  p->pipeline = gst_element_factory_make("playbin", NULL);
  if (!p->pipeline) {
    gtk_container_add(GTK_CONTAINER(box), gtk_label_new("Install GStreamer plugins-base to enable local playback."));
    return box;
  }
  p->paths = g_ptr_array_new_with_free_func(g_free);
  p->current = -1;
  guint flags;
  g_object_get(p->pipeline, "flags", &flags, NULL);
  g_object_set(p->pipeline, "flags", flags & ~5u, NULL); // Disable video and subtitles.
  GstBus *bus = gst_element_get_bus(p->pipeline);
  p->watch = gst_bus_add_watch(bus, on_bus, p);
  gst_object_unref(bus);
  GtkWidget *panes = gtk_paned_new(GTK_ORIENTATION_HORIZONTAL);
  gtk_box_pack_start(GTK_BOX(box), panes, TRUE, TRUE, 0);
  GtkWidget *left = gtk_box_new(GTK_ORIENTATION_VERTICAL, 8);
  gtk_widget_set_margin_end(left, 20);
  gtk_widget_set_size_request(left, 260, -1);
  gtk_paned_pack1(GTK_PANED(panes), left, TRUE, FALSE);
  p->art = gtk_drawing_area_new();
  gchar *icon = g_build_filename(docs_dir, "icon512.png", NULL);
  p->fallback = gdk_pixbuf_new_from_file(icon, NULL);
  g_free(icon);
  g_signal_connect(p->art, "draw", G_CALLBACK(draw_cover), p);
  gtk_box_pack_start(GTK_BOX(left), p->art, TRUE, TRUE, 0);
  p->status = gtk_label_new("Choose audio files to start listening");
  gtk_label_set_ellipsize(GTK_LABEL(p->status), PANGO_ELLIPSIZE_END);
  PangoAttrList *style = pango_attr_list_new();
  pango_attr_list_insert(style, pango_attr_scale_new(1.65));
  pango_attr_list_insert(style, pango_attr_weight_new(PANGO_WEIGHT_BOLD));
  gtk_label_set_attributes(GTK_LABEL(p->status), style);
  pango_attr_list_unref(style);
  gtk_container_add(GTK_CONTAINER(left), p->status);
  p->artist = gtk_label_new("Local player");
  gtk_label_set_ellipsize(GTK_LABEL(p->artist), PANGO_ELLIPSIZE_END);
  gtk_container_add(GTK_CONTAINER(left), p->artist);

  GtkWidget *right = gtk_box_new(GTK_ORIENTATION_VERTICAL, 12);
  gtk_widget_set_margin_start(right, 20);
  gtk_widget_set_size_request(right, 300, -1);
  gtk_paned_pack2(GTK_PANED(panes), right, TRUE, FALSE);
  gtk_paned_set_position(GTK_PANED(panes), 735);
  GtkWidget *head = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 16);
  GtkWidget *heading = gtk_label_new(NULL);
  gtk_label_set_markup(GTK_LABEL(heading), "<big><b>Play queue</b></big>");
  gtk_label_set_xalign(GTK_LABEL(heading), 0);
  gtk_box_pack_start(GTK_BOX(head), heading, TRUE, TRUE, 0);
  add_button(head, "Add audio files", G_CALLBACK(open_files), p);
  gtk_container_add(GTK_CONTAINER(right), head);
  GtkWidget *scroll = gtk_scrolled_window_new(NULL, NULL);
  gtk_scrolled_window_set_policy(GTK_SCROLLED_WINDOW(scroll), GTK_POLICY_NEVER, GTK_POLICY_AUTOMATIC);
  p->list = gtk_list_box_new();
  GtkWidget *empty = gtk_label_new("Your queue is empty");
  gtk_widget_show(empty);
  gtk_list_box_set_placeholder(GTK_LIST_BOX(p->list), empty);
  g_signal_connect(p->list, "row-activated", G_CALLBACK(activate_file), p);
  gtk_container_add(GTK_CONTAINER(scroll), p->list);
  gtk_box_pack_start(GTK_BOX(right), scroll, TRUE, TRUE, 0);
  GtkWidget *bar = gtk_box_new(GTK_ORIENTATION_HORIZONTAL, 12);
  add_button(bar, "Previous", G_CALLBACK(prev_file), p);
  p->toggle = add_button(bar, "Play", G_CALLBACK(toggle_file), p);
  gtk_style_context_add_class(gtk_widget_get_style_context(p->toggle), "music-play");
  add_button(bar, "Next", G_CALLBACK(next_file), p);
  p->position = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, 0, 100, 0.1);
  gtk_widget_set_tooltip_text(p->position, "Seek");
  gtk_scale_set_draw_value(GTK_SCALE(p->position), FALSE);
  g_signal_connect(p->position, "change-value", G_CALLBACK(seek_file), p);
  gtk_box_pack_start(GTK_BOX(bar), p->position, TRUE, TRUE, 0);
  p->clock = gtk_label_new("0:00 / 0:00");
  gtk_label_set_width_chars(GTK_LABEL(p->clock), 13);
  gtk_container_add(GTK_CONTAINER(bar), p->clock);
  GtkWidget *volume = gtk_scale_new_with_range(GTK_ORIENTATION_HORIZONTAL, 0, 1, 0.01);
  gtk_scale_set_draw_value(GTK_SCALE(volume), FALSE);
  gtk_widget_set_size_request(volume, 120, -1);
  gtk_widget_set_tooltip_text(volume, "Volume");
  g_signal_connect(volume, "value-changed", G_CALLBACK(volume_changed), p);
  gtk_range_set_value(GTK_RANGE(volume), 0.75);
  gtk_container_add(GTK_CONTAINER(bar), volume);
  gtk_container_add(GTK_CONTAINER(box), bar);
  p->timer = g_timeout_add(350, refresh_time, p);
  return box;
}

static void switch_view(GtkStack *stack, GParamSpec *property, gpointer data) {
  (void)property;
  LocalPlayer *p = data;
  GtkWidget *web = gtk_stack_get_child_by_name(stack, "music");
  if (gtk_stack_get_visible_child(stack) == web) {
    if (p->playing) set_playing(p, FALSE);
  } else {
    webkit_web_view_evaluate_javascript(WEBKIT_WEB_VIEW(web),
        "document.querySelector('#player .playbutton[aria-label=Pause]')?.click()",
        -1, NULL, NULL, NULL, NULL, NULL);
  }
}

static void close_local(LocalPlayer *p) {
  if (!p->pipeline) return;
  g_source_remove(p->timer);
  g_source_remove(p->watch);
  gst_element_set_state(p->pipeline, GST_STATE_NULL);
  gst_object_unref(p->pipeline);
  g_clear_object(&p->cover);
  g_clear_object(&p->fallback);
  g_ptr_array_unref(p->paths);
}

static GtkWidget *update_button;
static gchar *update_script, *executable;
static void check_updates(GtkButton *button, gpointer data);

static void checked(GObject *proc, GAsyncResult *res, gpointer manual) {
  gchar *output = NULL;
  gboolean ok = g_subprocess_communicate_utf8_finish(G_SUBPROCESS(proc), res, &output, NULL, NULL)
                && g_subprocess_get_successful(G_SUBPROCESS(proc));
  g_object_unref(proc);
  gtk_widget_set_sensitive(update_button, TRUE);
  gtk_button_set_label(GTK_BUTTON(update_button), "Check for updates");
  if (output) g_strstrip(output);
  if (ok && output && g_str_has_suffix(output, "installed")) {
    g_free(output);
    execl(executable, executable, (char *)NULL);
    gtk_button_set_label(GTK_BUTTON(update_button), "Restart Lofi Music to finish");
    return;
  }
  gboolean available = ok && output && g_regex_match_simple("^[0-9]+$", output, 0, 0);
  if (available || manual) {
    GtkWidget *dialog = gtk_message_dialog_new(GTK_WINDOW(gtk_widget_get_toplevel(update_button)),
        GTK_DIALOG_MODAL, GTK_MESSAGE_INFO, GTK_BUTTONS_NONE, "%s",
        available ? "A new version of Lofi Music is available." :
        ok ? "Lofi Music is up to date." : "Update failed. Check your connection, permissions and Python 3 installation.");
    if (available) {
      gtk_message_dialog_format_secondary_text(GTK_MESSAGE_DIALOG(dialog),
        "Build %s will restart Lofi Music. The local queue will close. A system password may be required.", output);
      gtk_dialog_add_button(GTK_DIALOG(dialog), "Update and restart", GTK_RESPONSE_ACCEPT);
    }
    gtk_dialog_add_button(GTK_DIALOG(dialog), available ? "Later" : "Close", GTK_RESPONSE_CANCEL);
    gint answer = gtk_dialog_run(GTK_DIALOG(dialog));
    gtk_widget_destroy(dialog);
    if (answer == GTK_RESPONSE_ACCEPT) check_updates(GTK_BUTTON(update_button), output);
  }
  g_free(output);
}

static void check_updates(GtkButton *button, gpointer data) {
  GSubprocess *proc = g_subprocess_new(G_SUBPROCESS_FLAGS_STDOUT_PIPE, NULL, "python3", "-I",
                                        update_script, data ? (const char *)data : "check", NULL);
  if (!proc) {
    if (button) gtk_button_set_label(button, "Python 3 required");
    return;
  }
  gtk_widget_set_sensitive(update_button, FALSE);
  gtk_button_set_label(GTK_BUTTON(update_button), data ? "Updating…" : "Checking…");
  g_subprocess_communicate_utf8_async(proc, NULL, NULL, checked, button ? GINT_TO_POINTER(1) : NULL);
}


int main(int argc, char **argv) {
  signal(SIGPIPE, SIG_IGN);
  gtk_init(&argc, &argv);
  gst_init(&argc, &argv);
  g_object_set(gtk_settings_get_default(), "gtk-application-prefer-dark-theme", TRUE, NULL);
  GtkCssProvider *theme = gtk_css_provider_new();
  gtk_css_provider_load_from_data(theme,
    "button.music-control { background-image:none; background-color:#29292e; color:#f3f3f6;"
    " min-height:36px; min-width:64px; padding:0 14px; border:1px solid #404046;"
    " border-radius:20px; box-shadow:none; text-shadow:none; transition:background-color 140ms ease-out; }"
    "button.music-control:hover { background-color:#3c3c43; }"
    "button.music-control:active { background-color:#19191d; }"
    "button.music-control:focus { outline:2px solid #a1edba; outline-offset:2px; }"
    "button.music-play { background-color:#1ed760; color:#06150b; border-color:transparent; font-weight:bold; }"
    "button.music-play:hover { background-color:#48ea80; }"
    "button.music-play:active { background-color:#17ae50; }"
    "scale highlight { background-color:#1ed760; }", -1, NULL);
  gtk_style_context_add_provider_for_screen(gdk_screen_get_default(), GTK_STYLE_PROVIDER(theme),
    GTK_STYLE_PROVIDER_PRIORITY_APPLICATION);
  g_object_unref(theme);
  g_set_prgname("Music");
  g_set_application_name("Lofi Music");
  copy_docs("docs");
  if (!g_file_test(docs_dir, G_FILE_TEST_IS_DIR)) {
    g_printerr("Music: could not find the bundled docs folder (%s)\n", docs_dir);
    return 1;
  }

  LocalPlayer local = {0};
  GtkWidget *files = local_view(&local);
  if (argc == 2 && !strcmp(argv[1], "--self-test")) {
    gboolean ok = local.pipeline && GTK_IS_LIST_BOX(local.list) && GTK_IS_SCALE(local.position) && GTK_IS_DRAWING_AREA(local.art) && local.fallback;
    close_local(&local);
    gtk_widget_destroy(files);
    return ok ? 0 : 1;
  }
  int port = 0;
  int srv = open_listener(&port);
  if (srv < 0) {
    g_printerr("Music: could not start the local app server\n");
    return 1;
  }
  pthread_t thread;
  if (pthread_create(&thread, NULL, accept_loop, GINT_TO_POINTER(srv)) != 0) {
    g_printerr("Music: could not start the local app server\n");
    return 1;
  }
  pthread_detach(thread);

  GtkWidget *window = gtk_window_new(GTK_WINDOW_TOPLEVEL);
  gtk_window_set_title(GTK_WINDOW(window), "Lofi Music");
  gtk_window_set_default_size(GTK_WINDOW(window), 1320, 840);
  gtk_window_set_icon_name(GTK_WINDOW(window), "music");
  char icon[PATH_MAX];
  snprintf(icon, sizeof icon, "%s/icon512.png", docs_dir);
  GError *icon_err = NULL;
  if (g_file_test(icon, G_FILE_TEST_EXISTS))
    gtk_window_set_icon_from_file(GTK_WINDOW(window), icon, &icon_err);
  if (icon_err) g_error_free(icon_err);
  g_signal_connect(window, "destroy", G_CALLBACK(gtk_main_quit), NULL);

  WebKitWebView *web = WEBKIT_WEB_VIEW(webkit_web_view_new());
  WebKitSettings *ws = webkit_web_view_get_settings(web);
  webkit_settings_set_enable_javascript(ws, TRUE);
  webkit_settings_set_enable_html5_local_storage(ws, TRUE);
  webkit_settings_set_enable_html5_database(ws, TRUE);
  webkit_settings_set_enable_media(ws, TRUE);
  webkit_settings_set_media_playback_requires_user_gesture(ws, FALSE);
  webkit_settings_set_enable_webaudio(ws, TRUE);
  webkit_settings_set_enable_developer_extras(ws, FALSE);
  webkit_settings_set_allow_file_access_from_file_urls(ws, FALSE);
  webkit_settings_set_allow_universal_access_from_file_urls(ws, FALSE);
  g_signal_connect(web, "decide-policy", G_CALLBACK(on_decide_policy), window);
  g_signal_connect(web, "create", G_CALLBACK(on_create), window);
  GtkWidget *stack = gtk_stack_new();
  gtk_stack_add_titled(GTK_STACK(stack), GTK_WIDGET(web), "music", "Lofi Music");
  gtk_stack_add_titled(GTK_STACK(stack), files, "files", "Local player");
  GtkWidget *header = gtk_header_bar_new();
  GtkWidget *tabs = gtk_stack_switcher_new();
  gtk_stack_switcher_set_stack(GTK_STACK_SWITCHER(tabs), GTK_STACK(stack));
  gtk_header_bar_set_custom_title(GTK_HEADER_BAR(header), tabs);
  gtk_header_bar_set_show_close_button(GTK_HEADER_BAR(header), TRUE);
  gtk_window_set_titlebar(GTK_WINDOW(window), header);
  gtk_container_add(GTK_CONTAINER(window), stack);
  g_signal_connect(stack, "notify::visible-child", G_CALLBACK(switch_view), &local);

  char url[64];
  snprintf(url, sizeof url, "http://127.0.0.1:%d/index.html", port);
  webkit_web_view_load_uri(web, url);
  executable = g_file_read_link("/proc/self/exe", NULL);
  gchar *parent = g_path_get_dirname(executable);
  update_script = g_build_filename(!strcmp(executable, "/usr/bin/music") ? "/usr/share/music" : parent, "update.py", NULL);
  g_free(parent);
  update_button = gtk_button_new_with_label("Check for updates");
  gtk_header_bar_pack_end(GTK_HEADER_BAR(header), update_button);
  g_signal_connect(update_button, "clicked", G_CALLBACK(check_updates), NULL);
  gtk_widget_show_all(window);
  check_updates(NULL, NULL);
  gtk_main();
  close_local(&local);
  close(srv);
  return 0;
}
