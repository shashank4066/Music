/*
 * Music for Linux: a GTK 3 + WebKitGTK window around the same web app used on the web and on
 * phones. A tiny loopback-only HTTP server serves the bundled docs/ folder, so the page runs
 * with a normal http origin: YouTube's official embedded player gets a proper Referer, the
 * public keyless search mirrors answer with normal CORS, and localStorage works as expected.
 *
 * Build: gcc -O2 -o Music linux/music.c $(pkg-config --cflags --libs gtk+-3.0 webkit2gtk-4.1) -pthread
 */
#define _GNU_SOURCE
#include <arpa/inet.h>
#include <errno.h>
#include <gtk/gtk.h>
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
  if (g_file_test("/usr/share/music/docs/index.html", G_FILE_TEST_EXISTS)) {
    snprintf(docs_dir, sizeof docs_dir, "%s", "/usr/share/music/docs");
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
  snprintf(docs_dir, sizeof docs_dir, "%s", dir);
}

int main(int argc, char **argv) {
  signal(SIGPIPE, SIG_IGN);
  gtk_init(&argc, &argv);
  g_set_prgname("Music");
  g_set_application_name("Music");
  copy_docs("docs");
  if (!g_file_test(docs_dir, G_FILE_TEST_IS_DIR)) {
    g_printerr("Music: could not find the bundled docs folder (%s)\n", docs_dir);
    return 1;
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
  gtk_window_set_title(GTK_WINDOW(window), "Music");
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
  gtk_container_add(GTK_CONTAINER(window), GTK_WIDGET(web));

  char url[64];
  snprintf(url, sizeof url, "http://127.0.0.1:%d/index.html", port);
  webkit_web_view_load_uri(web, url);
  gtk_widget_show_all(window);
  gtk_main();
  close(srv);
  return 0;
}
