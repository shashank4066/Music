// Curated real songs. Each entry plays through the official embedded player, and its cover
// is the song's real video thumbnail. Playlists, artists and albums are derived from the catalog.
// Tempos are rough genre-based estimates used only for prompted mixes, never displayed as facts.
const tempoByGenre={"Lofi":78,"Focus":70,"Indie":92,"Romantic":88,"Hip-Hop":96,"Bollywood":100,"Throwback":104,"Punjabi":110,"Pop":116,"Party":124,"Rock":128};
const raw=[
 ["fHI8X4OXluQ","Blinding Lights","The Weeknd","After Hours","Pop",204,"r0","a0"],
 ["JGwWNGJdvx8","Shape of You","Ed Sheeran","÷ (Divide)","Pop",264,"r1","a1"],
 ["TUVcZfQe-Kw","Levitating","Dua Lipa","Future Nostalgia","Pop",231,"r2","a2"],
 ["H5v3kku4y6Q","As It Was","Harry Styles","Harry's House","Pop",166,"r3","a3"],
 ["YQHsXMglC9A","Hello","Adele","25","Pop",367,"r4","a4"],
 ["LjhCEhWiKXk","Just the Way You Are","Bruno Mars","Doo-Wops & Hooligans","Pop",237,"r5","a5"],
 ["ic8j13piAhQ","Cruel Summer","Taylor Swift","Lover","Pop",180,"r6","a6"],
 ["DyDfgMOUjCI","bad guy","Billie Eilish","When We All Fall Asleep, Where Do We Go?","Pop",206,"r7","a7"],
 ["pQV0WEdT_OE","Circles","Post Malone","Hollywood's Bleeding","Pop",216,"r8","a8"],
 ["yKNxeF4KMsY","Yellow","Coldplay","Parachutes","Rock",273,"r9","a9"],
 ["BddP6PYo2gs","Kesariya","Arijit Singh","Brahmastra","Bollywood",173,"r10","a10"],
 ["3K66ntQkJko","Lover","Diljit Dosanjh","MoonChild Era","Punjabi",190,"r11","a11"],
 ["vX2cDW8LUWk","Excuses","AP Dhillon","Single","Punjabi",177,"r12","a12"],
 ["6RrEQJNZwPQ","No Love","Shubh","Single","Punjabi",171,"r13","a13"],
 ["NgsWGfUlwJI","Glimpse of Us","Joji","Smithereens","Lofi",235,"r14","a14"],
 ["hQ5x8pHoIPA","Feather","Nujabes","Modal Soul","Lofi",176,"r15","a15"],
 ["LkhPi6J5Xg0","Controlla","Idealism","Single","Lofi",108,"r16","a16"],
 ["B1ElJGOfUuc","Snowfall","Idealism","Single","Lofi",177,"r16","a16"],
 ["qnFcVpItds4","Get You The Moon","Kina","Things I Wanted To Tell You","Lofi",184,"r17","a17"],
 ["jJPMnTXl63E","Death Bed (Coffee for Your Head)","Powfu","Poems of the Past","Lofi",174,"r18","a18"],
 ["sElE_BfQ67s","Apocalypse","Cigarettes After Sex","Cigarettes After Sex","Lofi",291,"r19","a19"],
 ["QI8VrXkffcg","Nothing's Gonna Hurt You Baby","Cigarettes After Sex","I.","Lofi",287,"r19","a20"],
 ["L9l8zCOwEII","Sofia","Clairo","Immunity","Lofi",189,"r20","a21"],
 ["C6CeA6vRtW4","Coffee","Beabadoobee","Single","Lofi",118,"r21","a22"],
 ["V0X-SWiDr1g","Sunflower","Rex Orange County","Sunflower","Lofi",253,"r22","a23"],
 ["hKgl5-lkT8U","Best Part","Daniel Caesar","Freudian","Lofi",244,"r23","a24"],
 ["uzS3WG6__G4","Pink + White","Frank Ocean","Blonde","Lofi",185,"r24","a25"],
 ["LDY_XyxBu8A","Snooze","SZA","SOS","Lofi",281,"r25","a26"],
 ["Umqb9KENgmk","Tum Hi Ho","Arijit Singh","Aashiqui 2","Bollywood",268,"r10","a27"],
 ["Q1STE4r4Yww","Channa Mereya","Arijit Singh","Ae Dil Hai Mushkil","Bollywood",290,"r10","a28"],
 ["dXKrpx6cZQg","Ae Dil Hai Mushkil","Arijit Singh","Ae Dil Hai Mushkil","Bollywood",271,"r10","a28"],
 ["ElZfdU54Cp8","Apna Bana Le","Arijit Singh","Bhediya","Bollywood",205,"r10","a29"],
 ["1tsCjcq0G-U","O Maahi","Arijit Singh","Dunki","Bollywood",234,"r10","a30"],
 ["1If9aw74Tj4","Sunn Raha Hai","Shreya Ghoshal","Aashiqui 2","Bollywood",315,"r26","a31"],
 ["oq5Ocx_rEv8","Kal Ho Naa Ho","Sonu Nigam","Kal Ho Naa Ho","Bollywood",323,"r27","a32"],
 ["bKZTnnFU9HA","Kuch Kuch Hota Hai","Udit Narayan, Alka Yagnik","Kuch Kuch Hota Hai","Bollywood",309,"r28","a33"],
 ["g3S0MklEHy8","Lag Jaa Gale","Lata Mangeshkar","Woh Kaun Thi","Bollywood",248,"r29","a34"],
 ["RVeLrwoB_xw","Mere Sapno Ki Rani","Kishore Kumar","Aradhana","Bollywood",301,"r30","a35"],
 ["Xsn0QjMN3fM","Gulabi Aankhen","Mohammed Rafi","The Train","Bollywood",199,"r31","a36"],
 ["T94PHkuydcw","Kun Faya Kun","A.R. Rahman","Rockstar","Bollywood",381,"r32","a37"],
 ["Cb6wuzOurPc","Tum Se Hi","Mohit Chauhan","Jab We Met","Bollywood",339,"r33","a38"],
 ["IGCKGFWJlgw","Jeena Jeena","Atif Aslam","Badlapur","Bollywood",228,"r34","a39"],
 ["gvyUuxdRdR4","Raataan Lambiyan","Jubin Nautiyal","Shershaah","Bollywood",152,"r35","a40"],
 ["V7LwfY5U5WI","Ranjha","B Praak","Shershaah","Bollywood",194,"r36","a41"],
 ["SD4Z8dlZPd8","Genda Phool","Badshah","Single","Party",174,"r37","a42"],
 ["n2u81Ujc93g","Dilbar","Neha Kakkar","Satyameva Jayate","Party",133,"r38","a43"],
 ["NbyHNASFi6U","Blue Eyes","Honey Singh","Single","Party",243,"r39","a44"],
 ["CWfCp96-yck","Teri Ore","Rahat Fateh Ali Khan, Shreya Ghoshal","Singh Is Kinng","Bollywood",338,"r40","a45"],
 ["7Vj6c9vDrgE","Abhi Mujh Mein Kahin","Sonu Nigam","Agneepath","Bollywood",250,"r27","a46"],
 ["7Ya2U8XN_Zw","Uptown Funk","Mark Ronson","Uptown Special","Party",271,"r41","a47"],
 ["oygrmJFKYZY","Don't Start Now","Dua Lipa","Future Nostalgia","Party",182,"r2","a2"],
 ["IcrbM1l_BoI","Wake Me Up","Avicii","True","Party",273,"r42","a48"],
 ["JRfuAukYTKg","Titanium","David Guetta","Nothing but the Beat","Party",246,"r43","a49"],
 ["kOkQ4T5WO9E","This Is What You Came For","Calvin Harris","Single","Party",240,"r44","a50"],
 ["0zGcUoRlhmw","Closer","The Chainsmokers","Collage","Party",247,"r45","a51"],
 ["psn_rs_a5O0","Faded","Alan Walker","Different World","Party",213,"r46","a52"],
 ["IPYTxAHeR_o","Animals","Martin Garrix","Gold Skies","Party",188,"r47","a53"],
 ["2Abk1jAONjw","Just Dance","Lady Gaga","The Fame","Party",247,"r48","a54"],
 ["uSD4vsh1zDA","I Gotta Feeling","Black Eyed Peas","The E.N.D.","Party",292,"r49","a55"],
 ["9bZkp7q19f0","Gangnam Style","PSY","PSY 6 (Six Rules), Part 1","Party",253,"r50","a56"],
 ["GVhmynWOPoM","Proper Patola","Diljit Dosanjh","Single","Party",164,"r11","a57"],
 ["zHESy8XsJPs","Timber","Pitbull","Global Warming: Meltdown","Party",206,"r51","a58"],
 ["hLQl3WQQoQ0","Someone Like You","Adele","21","Romantic",285,"r4","a59"],
 ["2Vv-BfVoq4g","Perfect","Ed Sheeran","÷ (Divide)","Romantic",282,"r1","a1"],
 ["450p7goxZqg","All of Me","John Legend","Love in the Future","Romantic",308,"r52","a60"],
 ["ekzHIouo8Q4","When I Was Your Man","Bruno Mars","Unorthodox Jukebox","Romantic",235,"r5","a61"],
 ["WpyfrixXBqU","Thinking Out Loud","Ed Sheeran","x","Romantic",293,"r1","a62"],
 ["-BjZmE2gtdo","Lover","Taylor Swift","Lover","Romantic",239,"r6","a6"],
 ["Bxdx9Exb3xk","A Thousand Years","Christina Perri","The Twilight Saga: Breaking Dawn – Part 1","Romantic",286,"r53","a63"],
 ["xFYQQPAOz7Y","Lose Yourself","Eminem","8 Mile","Hip-Hop",328,"r54","a64"],
 ["PsO6ZnUZI0g","Stronger","Kanye West","Graduation","Hip-Hop",267,"r55","a65"],
 ["kXYiU_JCYtU","Numb","Linkin Park","Meteora","Rock",188,"r56","a66"],
 ["7wtfhZwyrcc","Believer","Imagine Dragons","Evolve","Rock",217,"r57","a67"],
 ["4AqjqOqNrjw","Thunder","Imagine Dragons","Evolve","Rock",188,"r57","a67"],
 ["LBr7kECsjcQ","Centuries","Fall Out Boy","American Beauty/American Psycho","Rock",272,"r58","a68"],
 ["tvTRZJ-4EyI","HUMBLE.","Kendrick Lamar","DAMN.","Hip-Hop",184,"r59","a69"],
 ["fGx6K90TmCI","X Gon' Give It to Ya","DMX","Grand Champ","Hip-Hop",219,"r60","a70"],
 ["YXxhtCtI55c","Zinda","Siddharth Mahadevan","Bhaag Milkha Bhaag","Bollywood",216,"r61","a71"],
 ["abiL84EAWSY","Sultan","Sukhwinder Singh, Shadab Faridi","Sultan","Bollywood",253,"r62","a72"],
 ["sRlA7JWTj04","Malhari","Ajay-Atul","Bajirao Mastani","Bollywood",245,"r63","a73"],
 ["cR2XilcGYOo","Bangarang","Skrillex","Bangarang","Party",217,"r64","a74"],
 ["yd8jh9QYfEs","Don't Stop the Music","Rihanna","Good Girl Gone Bad","Party",234,"r65","a75"],
 ["c56t7upa8Bk","Time","Hans Zimmer","Inception","Focus",276,"r66","a76"],
 ["1e9B31FLT-s","Experience","Ludovico Einaudi","In a Time Lapse","Focus",316,"r67","a77"],
 ["7maJOI3QMu0","River Flows in You","Yiruma","First Love","Focus",210,"r68","a78"],
 ["InyT9Gyoz_o","On the Nature of Daylight","Max Richter","The Blue Notebooks","Focus",397,"r69","a79"],
 ["S0Q4gqBUs7c","Kerala","Bonobo","Migration","Focus",244,"r70","a80"],
 ["W8VdVY8diqs","Awake","Tycho","Awake","Focus",284,"r71","a81"],
 ["OlaTeXX3uH8","An Ending (Ascent)","Brian Eno","Apollo: Atmospheres and Soundtracks","Focus",262,"r72","a82"],
 ["18GFDP5bLLs","Bombay Theme","A.R. Rahman","Bombay","Focus",319,"r32","a83"],
 ["qYcoJpqCha4","Aruarian Dance","Nujabes","Samurai Champloo Music Record: Departure","Focus",251,"r15","a84"],
 ["0kYc55bXJFI","Near Light","Ólafur Arnalds","Living Room Songs","Focus",209,"r73","a85"],
 ["JuSsvM8B4Jc","Cornfield Chase","Hans Zimmer","Interstellar","Focus",127,"r66","a86"],
 ["sfyyHlRQ_c0","Looped","Kiasmos","Kiasmos","Focus",378,"r74","a87"],
 ["ghIiUJviN6w","Solitude","Joep Beving","Solipsism","Focus",236,"r75","a88"],
 ["fJ9rUzIMcZQ","Bohemian Rhapsody","Queen","A Night at the Opera","Rock",360,"r76","a89"],
 ["HgzGwKwLmgM","Don't Stop Me Now","Queen","Jazz","Rock",215,"r76","a90"],
 ["-tJYN-eG1zk","We Will Rock You","Queen","News of the World","Rock",135,"r76","a91"],
 ["QkF3oxziUI4","Stairway to Heaven","Led Zeppelin","Led Zeppelin IV","Rock",483,"r77","a92"],
 ["HrxX9TBj2zY","Another Brick in the Wall, Pt. 2","Pink Floyd","The Wall","Rock",199,"r78","a93"],
 ["7f3EGjRxxNI","Comfortably Numb","Pink Floyd","The Wall","Rock",414,"r78","a93"],
 ["dLl4PZtxia8","Hotel California","Eagles","Hotel California","Rock",392,"r79","a94"],
 ["1k8craCGpgs","Don't Stop Believin'","Journey","Escape","Rock",251,"r80","a95"],
 ["lDK9QqIzhwk","Livin' on a Prayer","Bon Jovi","Slippery When Wet","Rock",249,"r81","a96"],
 ["1w7OgIMMRc4","Sweet Child o' Mine","Guns N' Roses","Appetite for Destruction","Rock",303,"r82","a97"],
 ["hTWKbfoikeg","Smells Like Teen Spirit","Nirvana","Nevermind","Rock",279,"r83","a98"],
 ["eVTXPUF4Oz4","In the End","Linkin Park","Hybrid Theory","Rock",219,"r56","a99"],
 ["hBvJyi3fbtA","Boulevard of Broken Dreams","Green Day","American Idiot","Rock",261,"r84","a100"],
 ["A_MjCqQoLLA","Hey Jude","The Beatles","Single","Rock",490,"r85","a101"],
 ["pAgnJDJN4VA","Back in Black","AC/DC","Back in Black","Rock",254,"r86","a102"],
 ["tAGnKpE4NCI","Nothing Else Matters","Metallica","Metallica","Rock",386,"r87","a103"],
 ["dvgZkm1xWPE","Viva la Vida","Coldplay","Viva la Vida or Death and All His Friends","Rock",243,"r9","a104"],
 ["1gU-ELcGGqg","God's Plan","Drake","Scorpion","Hip-Hop",199,"r88","a105"],
 ["Dst9gZkq1a8","goosebumps","Travis Scott","Birds in the Trap Sing McKnight","Hip-Hop",251,"r89","a106"],
 ["UceaB4D0jpo","rockstar","Post Malone","beerbongs & bentleys","Hip-Hop",242,"r8","a107"],
 ["5qm8PH4xAss","In da Club","50 Cent","Get Rich or Die Tryin'","Hip-Hop",248,"r90","a108"],
 ["QZXc39hT8t4","The Next Episode","Dr. Dre","2001","Hip-Hop",198,"r91","a109"],
 ["eaPzCHEQExs","Hypnotize","The Notorious B.I.G.","Life After Death","Hip-Hop",231,"r92","a110"],
 ["eXvBjCO19QY","Changes","2Pac","Greatest Hits","Hip-Hop",271,"r93","a111"],
 ["pGmbUdf6lEM","Mere Gully Mein","DIVINE","Gully Boy","Hip-Hop",177,"r94","a112"],
 ["iX4qQlm-0NY","Brown Rang","Honey Singh","International Villager","Hip-Hop",187,"r39","a113"],
 ["bdesdebUFLE","Paagal","Badshah","Single","Hip-Hop",184,"r37","a42"],
 ["PVjiKRfKpPI","Take Me to Church","Hozier","Hozier","Indie",257,"r95","a114"],
 ["GCdwKhTtNNw","Sweater Weather","The Neighbourhood","I Love You.","Indie",253,"r96","a115"],
 ["bpOSxM0rNPM","Do I Wanna Know?","Arctic Monkeys","AM","Indie",266,"r97","a116"],
 ["PgagPdVM7bk","Dreams","Fleetwood Mac","Rumours","Indie",258,"r98","a117"],
 ["95FyXUHv8hk","Skinny Love","Bon Iver","For Emma, Forever Ago","Indie",239,"r99","a118"],
 ["rGKfrgqWcv0","I Will Wait","Mumford & Sons","Babel","Indie",305,"r100","a119"],
 ["_adqP8Ks4iU","Little Talks","Of Monsters and Men","My Head Is an Animal","Indie",255,"r101","a120"],
 ["01bTOqDPmxE","Hallelujah","Jeff Buckley","Grace","Indie",430,"r102","a121"],
 ["G6Kspj3OO0s","Linger","The Cranberries","Everybody Else Is Doing It, So Why Can't We?","Indie",275,"r103","a122"],
 ["Il7Nv270zNk","cold/mess","Prateek Kuhad","cold/mess","Indie",368,"r104","a123"],
 ["gJLVTKhTnog","Husn","Anuv Jain","Single","Indie",240,"r105","a124"],
 ["v2-9rIL_f4w","Udd Gaye","Ritviz","Single","Indie",181,"r106","a125"],
 ["dCmp56tSSmA","Born to Shine","Diljit Dosanjh","GOAT","Punjabi",218,"r11","a126"],
 ["EZh7my_RASk","Ikk Kudi","Diljit Dosanjh","Udta Punjab","Punjabi",230,"r11","a127"],
 ["cqP8I5aaud8","Insane","AP Dhillon","Single","Punjabi",204,"r12","a12"],
 ["mZQH8CPQ-wo","With You","AP Dhillon","Single","Punjabi",155,"r12","a12"],
 ["DAqxAqq_jhg","Cheques","Shubh","Single","Punjabi",184,"r13","a13"],
 ["H1Cxq1MFCuo","So High","Sidhu Moose Wala","Single","Punjabi",234,"r107","a128"],
 ["YZAFd9o3RYQ","Legend","Sidhu Moose Wala","Legend","Punjabi",283,"r107","a129"],
 ["cWMxCE2HTag","Softly","Karan Aujla","Single","Punjabi",171,"r108","a130"],
 ["wequHd_6Dvw","Hint","Karan Aujla","Single","Punjabi",228,"r108","a130"],
 ["vVkPlzc5nAA","Dil Lutiya","Jazzy B","Romeo","Punjabi",184,"r109","a131"],
 ["Mvj-uMZ0fU4","Qismat","Ammy Virk","Qismat","Punjabi",252,"r110","a132"],
 ["z6Wq59qrdB0","I Want It That Way","Backstreet Boys","Millennium","Throwback",215,"r111","a133"],
 ["C27NShgTQE4","Bye Bye Bye","*NSYNC","No Strings Attached","Throwback",203,"r112","a134"],
 ["C-u5WLJ9Yk4","...Baby One More Time","Britney Spears","...Baby One More Time","Throwback",237,"r113","a135"],
 ["LOZuxwVk7TU","Toxic","Britney Spears","In the Zone","Throwback",212,"r113","a136"],
 ["PWgvGjAhvIw","Hey Ya!","Outkast","Speakerboxxx/The Love Below","Throwback",304,"r114","a137"],
 ["GxBSyx85Kp8","Yeah!","Usher","Confessions","Throwback",253,"r115","a138"],
 ["dW2MmuA1nI4","Temperature","Sean Paul","The Trinity","Throwback",217,"r116","a139"],
 ["DUT5rEU6pqM","Hips Don't Lie","Shakira","Oral Fixation, Vol. 2","Throwback",219,"r117","a140"],
 ["CvBfHwUxHIk","Umbrella","Rihanna","Good Girl Gone Bad","Throwback",255,"r65","a75"],
 ["4m48GqaOz90","Boom Boom Pow","Black Eyed Peas","The E.N.D.","Throwback",210,"r49","a55"],
 ["vIaH35-MLsk","Right Now (Na Na Na)","Akon","Freedom","Throwback",301,"r118","a141"],
 ["MrTz5xjmso4","Beautiful Girls","Sean Kingston","Sean Kingston","Throwback",262,"r119","a142"],
 ["d020hcWA_Wg","Clocks","Coldplay","A Rush of Blood to the Head","Throwback",256,"r9","a143"],
 ["YVkUvmDQ3HY","Without Me","Eminem","The Eminem Show","Throwback",298,"r54","a144"],
 ["plUxChXs3w8","Kajra Re","Alisha Chinai, Shankar Mahadevan","Bunty Aur Babli","Bollywood",239,"r120","a145"],
 ["T2fqkODA3wg","Chammak Challo","Akon","Ra.One","Throwback",294,"r118","a146"],
 ["ERiB-3wZaNw","Teri Meri","Shreya Ghoshal","Bodyguard","Throwback",326,"r26","a147"],
 ["D8XFTglfSMg","Pee Loon","Mohit Chauhan","Once Upon a Time in Mumbaai","Bollywood",256,"r33","a148"],
 ["cNV5hLSa9H8","Tujhe Dekha To","Kumar Sanu, Lata Mangeshkar","Dilwale Dulhania Le Jayenge","Throwback",314,"r121","a149"],
 ["ZYotlBxpM3Q","Pehla Nasha","Udit Narayan, Sadhana Sargam","Jo Jeeta Wohi Sikandar","Throwback",295,"r28","a150"],
 ["ewlzLEDkl28","Ek Pal Ka Jeena","Udit Narayan","Kaho Naa Pyaar Hai","Throwback",413,"r28","a151"],
];
const catalog=raw.map(([yt,name,artist,album,genre,duration,artistId,albumId],i)=>({id:'yt'+yt,yt,name,artist,album,genre,bpm:tempoByGenre[genre]||100,seed:i+1,image:'https://i.ytimg.com/vi/'+yt+'/mqdefault.jpg',artistId,albumId,duration,type:'Music'}));
const artists=[
 {"id":"r10","name":"Arijit Singh","artist":"Arijit Singh","kind":"Artist","image":"https://i.ytimg.com/vi/BddP6PYo2gs/mqdefault.jpg"},
 {"id":"r11","name":"Diljit Dosanjh","artist":"Diljit Dosanjh","kind":"Artist","image":"https://i.ytimg.com/vi/3K66ntQkJko/mqdefault.jpg"},
 {"id":"r12","name":"AP Dhillon","artist":"AP Dhillon","kind":"Artist","image":"https://i.ytimg.com/vi/vX2cDW8LUWk/mqdefault.jpg"},
 {"id":"r9","name":"Coldplay","artist":"Coldplay","kind":"Artist","image":"https://i.ytimg.com/vi/yKNxeF4KMsY/mqdefault.jpg"},
 {"id":"r1","name":"Ed Sheeran","artist":"Ed Sheeran","kind":"Artist","image":"https://i.ytimg.com/vi/JGwWNGJdvx8/mqdefault.jpg"},
 {"id":"r76","name":"Queen","artist":"Queen","kind":"Artist","image":"https://i.ytimg.com/vi/fJ9rUzIMcZQ/mqdefault.jpg"},
 {"id":"r28","name":"Udit Narayan","artist":"Udit Narayan","kind":"Artist","image":"https://i.ytimg.com/vi/bKZTnnFU9HA/mqdefault.jpg"},
 {"id":"r32","name":"A.R. Rahman","artist":"A.R. Rahman","kind":"Artist","image":"https://i.ytimg.com/vi/T94PHkuydcw/mqdefault.jpg"},
 {"id":"r4","name":"Adele","artist":"Adele","kind":"Artist","image":"https://i.ytimg.com/vi/YQHsXMglC9A/mqdefault.jpg"},
 {"id":"r118","name":"Akon","artist":"Akon","kind":"Artist","image":"https://i.ytimg.com/vi/vIaH35-MLsk/mqdefault.jpg"},
 {"id":"r37","name":"Badshah","artist":"Badshah","kind":"Artist","image":"https://i.ytimg.com/vi/SD4Z8dlZPd8/mqdefault.jpg"},
 {"id":"r49","name":"Black Eyed Peas","artist":"Black Eyed Peas","kind":"Artist","image":"https://i.ytimg.com/vi/uSD4vsh1zDA/mqdefault.jpg"},
 {"id":"r113","name":"Britney Spears","artist":"Britney Spears","kind":"Artist","image":"https://i.ytimg.com/vi/C-u5WLJ9Yk4/mqdefault.jpg"},
 {"id":"r5","name":"Bruno Mars","artist":"Bruno Mars","kind":"Artist","image":"https://i.ytimg.com/vi/LjhCEhWiKXk/mqdefault.jpg"},
 {"id":"r19","name":"Cigarettes After Sex","artist":"Cigarettes After Sex","kind":"Artist","image":"https://i.ytimg.com/vi/sElE_BfQ67s/mqdefault.jpg"},
 {"id":"r2","name":"Dua Lipa","artist":"Dua Lipa","kind":"Artist","image":"https://i.ytimg.com/vi/TUVcZfQe-Kw/mqdefault.jpg"},
 {"id":"r54","name":"Eminem","artist":"Eminem","kind":"Artist","image":"https://i.ytimg.com/vi/xFYQQPAOz7Y/mqdefault.jpg"},
 {"id":"r66","name":"Hans Zimmer","artist":"Hans Zimmer","kind":"Artist","image":"https://i.ytimg.com/vi/c56t7upa8Bk/mqdefault.jpg"},
 {"id":"r39","name":"Honey Singh","artist":"Honey Singh","kind":"Artist","image":"https://i.ytimg.com/vi/NbyHNASFi6U/mqdefault.jpg"},
 {"id":"r16","name":"Idealism","artist":"Idealism","kind":"Artist","image":"https://i.ytimg.com/vi/LkhPi6J5Xg0/mqdefault.jpg"},
 {"id":"r57","name":"Imagine Dragons","artist":"Imagine Dragons","kind":"Artist","image":"https://i.ytimg.com/vi/7wtfhZwyrcc/mqdefault.jpg"},
 {"id":"r108","name":"Karan Aujla","artist":"Karan Aujla","kind":"Artist","image":"https://i.ytimg.com/vi/cWMxCE2HTag/mqdefault.jpg"},
 {"id":"r56","name":"Linkin Park","artist":"Linkin Park","kind":"Artist","image":"https://i.ytimg.com/vi/kXYiU_JCYtU/mqdefault.jpg"},
 {"id":"r33","name":"Mohit Chauhan","artist":"Mohit Chauhan","kind":"Artist","image":"https://i.ytimg.com/vi/Cb6wuzOurPc/mqdefault.jpg"},
 {"id":"r15","name":"Nujabes","artist":"Nujabes","kind":"Artist","image":"https://i.ytimg.com/vi/hQ5x8pHoIPA/mqdefault.jpg"},
 {"id":"r78","name":"Pink Floyd","artist":"Pink Floyd","kind":"Artist","image":"https://i.ytimg.com/vi/HrxX9TBj2zY/mqdefault.jpg"},
 {"id":"r8","name":"Post Malone","artist":"Post Malone","kind":"Artist","image":"https://i.ytimg.com/vi/pQV0WEdT_OE/mqdefault.jpg"},
 {"id":"r65","name":"Rihanna","artist":"Rihanna","kind":"Artist","image":"https://i.ytimg.com/vi/yd8jh9QYfEs/mqdefault.jpg"},
 {"id":"r26","name":"Shreya Ghoshal","artist":"Shreya Ghoshal","kind":"Artist","image":"https://i.ytimg.com/vi/1If9aw74Tj4/mqdefault.jpg"},
 {"id":"r13","name":"Shubh","artist":"Shubh","kind":"Artist","image":"https://i.ytimg.com/vi/6RrEQJNZwPQ/mqdefault.jpg"},
 {"id":"r107","name":"Sidhu Moose Wala","artist":"Sidhu Moose Wala","kind":"Artist","image":"https://i.ytimg.com/vi/H1Cxq1MFCuo/mqdefault.jpg"},
 {"id":"r27","name":"Sonu Nigam","artist":"Sonu Nigam","kind":"Artist","image":"https://i.ytimg.com/vi/oq5Ocx_rEv8/mqdefault.jpg"},
 {"id":"r6","name":"Taylor Swift","artist":"Taylor Swift","kind":"Artist","image":"https://i.ytimg.com/vi/ic8j13piAhQ/mqdefault.jpg"},
 {"id":"r112","name":"*NSYNC","artist":"*NSYNC","kind":"Artist","image":"https://i.ytimg.com/vi/C27NShgTQE4/mqdefault.jpg"},
 {"id":"r93","name":"2Pac","artist":"2Pac","kind":"Artist","image":"https://i.ytimg.com/vi/eXvBjCO19QY/mqdefault.jpg"},
 {"id":"r90","name":"50 Cent","artist":"50 Cent","kind":"Artist","image":"https://i.ytimg.com/vi/5qm8PH4xAss/mqdefault.jpg"},
 {"id":"r86","name":"AC/DC","artist":"AC/DC","kind":"Artist","image":"https://i.ytimg.com/vi/pAgnJDJN4VA/mqdefault.jpg"},
 {"id":"r63","name":"Ajay-Atul","artist":"Ajay-Atul","kind":"Artist","image":"https://i.ytimg.com/vi/sRlA7JWTj04/mqdefault.jpg"},
 {"id":"r46","name":"Alan Walker","artist":"Alan Walker","kind":"Artist","image":"https://i.ytimg.com/vi/psn_rs_a5O0/mqdefault.jpg"},
 {"id":"r120","name":"Alisha Chinai","artist":"Alisha Chinai","kind":"Artist","image":"https://i.ytimg.com/vi/plUxChXs3w8/mqdefault.jpg"},
 {"id":"r110","name":"Ammy Virk","artist":"Ammy Virk","kind":"Artist","image":"https://i.ytimg.com/vi/Mvj-uMZ0fU4/mqdefault.jpg"},
 {"id":"r105","name":"Anuv Jain","artist":"Anuv Jain","kind":"Artist","image":"https://i.ytimg.com/vi/gJLVTKhTnog/mqdefault.jpg"},
 {"id":"r97","name":"Arctic Monkeys","artist":"Arctic Monkeys","kind":"Artist","image":"https://i.ytimg.com/vi/bpOSxM0rNPM/mqdefault.jpg"},
 {"id":"r34","name":"Atif Aslam","artist":"Atif Aslam","kind":"Artist","image":"https://i.ytimg.com/vi/IGCKGFWJlgw/mqdefault.jpg"},
 {"id":"r42","name":"Avicii","artist":"Avicii","kind":"Artist","image":"https://i.ytimg.com/vi/IcrbM1l_BoI/mqdefault.jpg"},
 {"id":"r36","name":"B Praak","artist":"B Praak","kind":"Artist","image":"https://i.ytimg.com/vi/V7LwfY5U5WI/mqdefault.jpg"},
 {"id":"r111","name":"Backstreet Boys","artist":"Backstreet Boys","kind":"Artist","image":"https://i.ytimg.com/vi/z6Wq59qrdB0/mqdefault.jpg"},
 {"id":"r21","name":"Beabadoobee","artist":"Beabadoobee","kind":"Artist","image":"https://i.ytimg.com/vi/C6CeA6vRtW4/mqdefault.jpg"},
 {"id":"r7","name":"Billie Eilish","artist":"Billie Eilish","kind":"Artist","image":"https://i.ytimg.com/vi/DyDfgMOUjCI/mqdefault.jpg"},
 {"id":"r99","name":"Bon Iver","artist":"Bon Iver","kind":"Artist","image":"https://i.ytimg.com/vi/95FyXUHv8hk/mqdefault.jpg"},
 {"id":"r81","name":"Bon Jovi","artist":"Bon Jovi","kind":"Artist","image":"https://i.ytimg.com/vi/lDK9QqIzhwk/mqdefault.jpg"},
 {"id":"r70","name":"Bonobo","artist":"Bonobo","kind":"Artist","image":"https://i.ytimg.com/vi/S0Q4gqBUs7c/mqdefault.jpg"},
 {"id":"r72","name":"Brian Eno","artist":"Brian Eno","kind":"Artist","image":"https://i.ytimg.com/vi/OlaTeXX3uH8/mqdefault.jpg"},
 {"id":"r44","name":"Calvin Harris","artist":"Calvin Harris","kind":"Artist","image":"https://i.ytimg.com/vi/kOkQ4T5WO9E/mqdefault.jpg"},
 {"id":"r53","name":"Christina Perri","artist":"Christina Perri","kind":"Artist","image":"https://i.ytimg.com/vi/Bxdx9Exb3xk/mqdefault.jpg"},
 {"id":"r20","name":"Clairo","artist":"Clairo","kind":"Artist","image":"https://i.ytimg.com/vi/L9l8zCOwEII/mqdefault.jpg"},
 {"id":"r23","name":"Daniel Caesar","artist":"Daniel Caesar","kind":"Artist","image":"https://i.ytimg.com/vi/hKgl5-lkT8U/mqdefault.jpg"},
 {"id":"r43","name":"David Guetta","artist":"David Guetta","kind":"Artist","image":"https://i.ytimg.com/vi/JRfuAukYTKg/mqdefault.jpg"},
 {"id":"r94","name":"DIVINE","artist":"DIVINE","kind":"Artist","image":"https://i.ytimg.com/vi/pGmbUdf6lEM/mqdefault.jpg"},
 {"id":"r60","name":"DMX","artist":"DMX","kind":"Artist","image":"https://i.ytimg.com/vi/fGx6K90TmCI/mqdefault.jpg"},
 {"id":"r91","name":"Dr. Dre","artist":"Dr. Dre","kind":"Artist","image":"https://i.ytimg.com/vi/QZXc39hT8t4/mqdefault.jpg"},
 {"id":"r88","name":"Drake","artist":"Drake","kind":"Artist","image":"https://i.ytimg.com/vi/1gU-ELcGGqg/mqdefault.jpg"},
 {"id":"r79","name":"Eagles","artist":"Eagles","kind":"Artist","image":"https://i.ytimg.com/vi/dLl4PZtxia8/mqdefault.jpg"},
 {"id":"r58","name":"Fall Out Boy","artist":"Fall Out Boy","kind":"Artist","image":"https://i.ytimg.com/vi/LBr7kECsjcQ/mqdefault.jpg"},
 {"id":"r98","name":"Fleetwood Mac","artist":"Fleetwood Mac","kind":"Artist","image":"https://i.ytimg.com/vi/PgagPdVM7bk/mqdefault.jpg"},
 {"id":"r24","name":"Frank Ocean","artist":"Frank Ocean","kind":"Artist","image":"https://i.ytimg.com/vi/uzS3WG6__G4/mqdefault.jpg"},
 {"id":"r84","name":"Green Day","artist":"Green Day","kind":"Artist","image":"https://i.ytimg.com/vi/hBvJyi3fbtA/mqdefault.jpg"},
 {"id":"r82","name":"Guns N' Roses","artist":"Guns N' Roses","kind":"Artist","image":"https://i.ytimg.com/vi/1w7OgIMMRc4/mqdefault.jpg"},
 {"id":"r3","name":"Harry Styles","artist":"Harry Styles","kind":"Artist","image":"https://i.ytimg.com/vi/H5v3kku4y6Q/mqdefault.jpg"},
 {"id":"r95","name":"Hozier","artist":"Hozier","kind":"Artist","image":"https://i.ytimg.com/vi/PVjiKRfKpPI/mqdefault.jpg"},
 {"id":"r109","name":"Jazzy B","artist":"Jazzy B","kind":"Artist","image":"https://i.ytimg.com/vi/vVkPlzc5nAA/mqdefault.jpg"},
 {"id":"r102","name":"Jeff Buckley","artist":"Jeff Buckley","kind":"Artist","image":"https://i.ytimg.com/vi/01bTOqDPmxE/mqdefault.jpg"},
 {"id":"r75","name":"Joep Beving","artist":"Joep Beving","kind":"Artist","image":"https://i.ytimg.com/vi/ghIiUJviN6w/mqdefault.jpg"},
 {"id":"r52","name":"John Legend","artist":"John Legend","kind":"Artist","image":"https://i.ytimg.com/vi/450p7goxZqg/mqdefault.jpg"},
 {"id":"r14","name":"Joji","artist":"Joji","kind":"Artist","image":"https://i.ytimg.com/vi/NgsWGfUlwJI/mqdefault.jpg"},
 {"id":"r80","name":"Journey","artist":"Journey","kind":"Artist","image":"https://i.ytimg.com/vi/1k8craCGpgs/mqdefault.jpg"},
 {"id":"r35","name":"Jubin Nautiyal","artist":"Jubin Nautiyal","kind":"Artist","image":"https://i.ytimg.com/vi/gvyUuxdRdR4/mqdefault.jpg"},
 {"id":"r55","name":"Kanye West","artist":"Kanye West","kind":"Artist","image":"https://i.ytimg.com/vi/PsO6ZnUZI0g/mqdefault.jpg"},
 {"id":"r59","name":"Kendrick Lamar","artist":"Kendrick Lamar","kind":"Artist","image":"https://i.ytimg.com/vi/tvTRZJ-4EyI/mqdefault.jpg"},
 {"id":"r74","name":"Kiasmos","artist":"Kiasmos","kind":"Artist","image":"https://i.ytimg.com/vi/sfyyHlRQ_c0/mqdefault.jpg"},
 {"id":"r17","name":"Kina","artist":"Kina","kind":"Artist","image":"https://i.ytimg.com/vi/qnFcVpItds4/mqdefault.jpg"},
 {"id":"r30","name":"Kishore Kumar","artist":"Kishore Kumar","kind":"Artist","image":"https://i.ytimg.com/vi/RVeLrwoB_xw/mqdefault.jpg"},
 {"id":"r121","name":"Kumar Sanu","artist":"Kumar Sanu","kind":"Artist","image":"https://i.ytimg.com/vi/cNV5hLSa9H8/mqdefault.jpg"},
 {"id":"r48","name":"Lady Gaga","artist":"Lady Gaga","kind":"Artist","image":"https://i.ytimg.com/vi/2Abk1jAONjw/mqdefault.jpg"},
 {"id":"r29","name":"Lata Mangeshkar","artist":"Lata Mangeshkar","kind":"Artist","image":"https://i.ytimg.com/vi/g3S0MklEHy8/mqdefault.jpg"},
 {"id":"r77","name":"Led Zeppelin","artist":"Led Zeppelin","kind":"Artist","image":"https://i.ytimg.com/vi/QkF3oxziUI4/mqdefault.jpg"},
 {"id":"r67","name":"Ludovico Einaudi","artist":"Ludovico Einaudi","kind":"Artist","image":"https://i.ytimg.com/vi/1e9B31FLT-s/mqdefault.jpg"},
 {"id":"r41","name":"Mark Ronson","artist":"Mark Ronson","kind":"Artist","image":"https://i.ytimg.com/vi/7Ya2U8XN_Zw/mqdefault.jpg"},
 {"id":"r47","name":"Martin Garrix","artist":"Martin Garrix","kind":"Artist","image":"https://i.ytimg.com/vi/IPYTxAHeR_o/mqdefault.jpg"},
 {"id":"r69","name":"Max Richter","artist":"Max Richter","kind":"Artist","image":"https://i.ytimg.com/vi/InyT9Gyoz_o/mqdefault.jpg"},
 {"id":"r87","name":"Metallica","artist":"Metallica","kind":"Artist","image":"https://i.ytimg.com/vi/tAGnKpE4NCI/mqdefault.jpg"},
 {"id":"r31","name":"Mohammed Rafi","artist":"Mohammed Rafi","kind":"Artist","image":"https://i.ytimg.com/vi/Xsn0QjMN3fM/mqdefault.jpg"},
 {"id":"r100","name":"Mumford & Sons","artist":"Mumford & Sons","kind":"Artist","image":"https://i.ytimg.com/vi/rGKfrgqWcv0/mqdefault.jpg"},
 {"id":"r38","name":"Neha Kakkar","artist":"Neha Kakkar","kind":"Artist","image":"https://i.ytimg.com/vi/n2u81Ujc93g/mqdefault.jpg"},
 {"id":"r83","name":"Nirvana","artist":"Nirvana","kind":"Artist","image":"https://i.ytimg.com/vi/hTWKbfoikeg/mqdefault.jpg"},
 {"id":"r101","name":"Of Monsters and Men","artist":"Of Monsters and Men","kind":"Artist","image":"https://i.ytimg.com/vi/_adqP8Ks4iU/mqdefault.jpg"},
 {"id":"r73","name":"Ólafur Arnalds","artist":"Ólafur Arnalds","kind":"Artist","image":"https://i.ytimg.com/vi/0kYc55bXJFI/mqdefault.jpg"},
 {"id":"r114","name":"Outkast","artist":"Outkast","kind":"Artist","image":"https://i.ytimg.com/vi/PWgvGjAhvIw/mqdefault.jpg"},
 {"id":"r51","name":"Pitbull","artist":"Pitbull","kind":"Artist","image":"https://i.ytimg.com/vi/zHESy8XsJPs/mqdefault.jpg"},
 {"id":"r18","name":"Powfu","artist":"Powfu","kind":"Artist","image":"https://i.ytimg.com/vi/jJPMnTXl63E/mqdefault.jpg"},
 {"id":"r104","name":"Prateek Kuhad","artist":"Prateek Kuhad","kind":"Artist","image":"https://i.ytimg.com/vi/Il7Nv270zNk/mqdefault.jpg"},
 {"id":"r50","name":"PSY","artist":"PSY","kind":"Artist","image":"https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg"},
 {"id":"r40","name":"Rahat Fateh Ali Khan","artist":"Rahat Fateh Ali Khan","kind":"Artist","image":"https://i.ytimg.com/vi/CWfCp96-yck/mqdefault.jpg"},
 {"id":"r22","name":"Rex Orange County","artist":"Rex Orange County","kind":"Artist","image":"https://i.ytimg.com/vi/V0X-SWiDr1g/mqdefault.jpg"},
 {"id":"r106","name":"Ritviz","artist":"Ritviz","kind":"Artist","image":"https://i.ytimg.com/vi/v2-9rIL_f4w/mqdefault.jpg"},
 {"id":"r119","name":"Sean Kingston","artist":"Sean Kingston","kind":"Artist","image":"https://i.ytimg.com/vi/MrTz5xjmso4/mqdefault.jpg"},
 {"id":"r116","name":"Sean Paul","artist":"Sean Paul","kind":"Artist","image":"https://i.ytimg.com/vi/dW2MmuA1nI4/mqdefault.jpg"},
 {"id":"r117","name":"Shakira","artist":"Shakira","kind":"Artist","image":"https://i.ytimg.com/vi/DUT5rEU6pqM/mqdefault.jpg"},
 {"id":"r61","name":"Siddharth Mahadevan","artist":"Siddharth Mahadevan","kind":"Artist","image":"https://i.ytimg.com/vi/YXxhtCtI55c/mqdefault.jpg"},
 {"id":"r64","name":"Skrillex","artist":"Skrillex","kind":"Artist","image":"https://i.ytimg.com/vi/cR2XilcGYOo/mqdefault.jpg"},
 {"id":"r62","name":"Sukhwinder Singh","artist":"Sukhwinder Singh","kind":"Artist","image":"https://i.ytimg.com/vi/abiL84EAWSY/mqdefault.jpg"},
 {"id":"r25","name":"SZA","artist":"SZA","kind":"Artist","image":"https://i.ytimg.com/vi/LDY_XyxBu8A/mqdefault.jpg"},
 {"id":"r85","name":"The Beatles","artist":"The Beatles","kind":"Artist","image":"https://i.ytimg.com/vi/A_MjCqQoLLA/mqdefault.jpg"},
 {"id":"r45","name":"The Chainsmokers","artist":"The Chainsmokers","kind":"Artist","image":"https://i.ytimg.com/vi/0zGcUoRlhmw/mqdefault.jpg"},
 {"id":"r103","name":"The Cranberries","artist":"The Cranberries","kind":"Artist","image":"https://i.ytimg.com/vi/G6Kspj3OO0s/mqdefault.jpg"},
 {"id":"r96","name":"The Neighbourhood","artist":"The Neighbourhood","kind":"Artist","image":"https://i.ytimg.com/vi/GCdwKhTtNNw/mqdefault.jpg"},
 {"id":"r92","name":"The Notorious B.I.G.","artist":"The Notorious B.I.G.","kind":"Artist","image":"https://i.ytimg.com/vi/eaPzCHEQExs/mqdefault.jpg"},
 {"id":"r0","name":"The Weeknd","artist":"The Weeknd","kind":"Artist","image":"https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg"},
 {"id":"r89","name":"Travis Scott","artist":"Travis Scott","kind":"Artist","image":"https://i.ytimg.com/vi/Dst9gZkq1a8/mqdefault.jpg"},
 {"id":"r71","name":"Tycho","artist":"Tycho","kind":"Artist","image":"https://i.ytimg.com/vi/W8VdVY8diqs/mqdefault.jpg"},
 {"id":"r115","name":"Usher","artist":"Usher","kind":"Artist","image":"https://i.ytimg.com/vi/GxBSyx85Kp8/mqdefault.jpg"},
 {"id":"r68","name":"Yiruma","artist":"Yiruma","kind":"Artist","image":"https://i.ytimg.com/vi/7maJOI3QMu0/mqdefault.jpg"},
];
const albums=[
 {"id":"a0","name":"After Hours","artist":"The Weeknd","artistId":"r0","kind":"Album","image":"https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg"},
 {"id":"a1","name":"÷ (Divide)","artist":"Ed Sheeran","artistId":"r1","kind":"Album","image":"https://i.ytimg.com/vi/JGwWNGJdvx8/mqdefault.jpg"},
 {"id":"a2","name":"Future Nostalgia","artist":"Dua Lipa","artistId":"r2","kind":"Album","image":"https://i.ytimg.com/vi/TUVcZfQe-Kw/mqdefault.jpg"},
 {"id":"a3","name":"Harry's House","artist":"Harry Styles","artistId":"r3","kind":"Album","image":"https://i.ytimg.com/vi/H5v3kku4y6Q/mqdefault.jpg"},
 {"id":"a4","name":"25","artist":"Adele","artistId":"r4","kind":"Album","image":"https://i.ytimg.com/vi/YQHsXMglC9A/mqdefault.jpg"},
 {"id":"a5","name":"Doo-Wops & Hooligans","artist":"Bruno Mars","artistId":"r5","kind":"Album","image":"https://i.ytimg.com/vi/LjhCEhWiKXk/mqdefault.jpg"},
 {"id":"a6","name":"Lover","artist":"Taylor Swift","artistId":"r6","kind":"Album","image":"https://i.ytimg.com/vi/ic8j13piAhQ/mqdefault.jpg"},
 {"id":"a7","name":"When We All Fall Asleep, Where Do We Go?","artist":"Billie Eilish","artistId":"r7","kind":"Album","image":"https://i.ytimg.com/vi/DyDfgMOUjCI/mqdefault.jpg"},
 {"id":"a8","name":"Hollywood's Bleeding","artist":"Post Malone","artistId":"r8","kind":"Album","image":"https://i.ytimg.com/vi/pQV0WEdT_OE/mqdefault.jpg"},
 {"id":"a9","name":"Parachutes","artist":"Coldplay","artistId":"r9","kind":"Album","image":"https://i.ytimg.com/vi/yKNxeF4KMsY/mqdefault.jpg"},
 {"id":"a10","name":"Brahmastra","artist":"Arijit Singh","artistId":"r10","kind":"Album","image":"https://i.ytimg.com/vi/BddP6PYo2gs/mqdefault.jpg"},
 {"id":"a11","name":"MoonChild Era","artist":"Diljit Dosanjh","artistId":"r11","kind":"Album","image":"https://i.ytimg.com/vi/3K66ntQkJko/mqdefault.jpg"},
 {"id":"a12","name":"Single","artist":"AP Dhillon","artistId":"r12","kind":"Album","image":"https://i.ytimg.com/vi/vX2cDW8LUWk/mqdefault.jpg"},
 {"id":"a13","name":"Single","artist":"Shubh","artistId":"r13","kind":"Album","image":"https://i.ytimg.com/vi/6RrEQJNZwPQ/mqdefault.jpg"},
 {"id":"a14","name":"Smithereens","artist":"Joji","artistId":"r14","kind":"Album","image":"https://i.ytimg.com/vi/NgsWGfUlwJI/mqdefault.jpg"},
 {"id":"a15","name":"Modal Soul","artist":"Nujabes","artistId":"r15","kind":"Album","image":"https://i.ytimg.com/vi/hQ5x8pHoIPA/mqdefault.jpg"},
 {"id":"a16","name":"Single","artist":"Idealism","artistId":"r16","kind":"Album","image":"https://i.ytimg.com/vi/LkhPi6J5Xg0/mqdefault.jpg"},
 {"id":"a17","name":"Things I Wanted To Tell You","artist":"Kina","artistId":"r17","kind":"Album","image":"https://i.ytimg.com/vi/qnFcVpItds4/mqdefault.jpg"},
 {"id":"a18","name":"Poems of the Past","artist":"Powfu","artistId":"r18","kind":"Album","image":"https://i.ytimg.com/vi/jJPMnTXl63E/mqdefault.jpg"},
 {"id":"a19","name":"Cigarettes After Sex","artist":"Cigarettes After Sex","artistId":"r19","kind":"Album","image":"https://i.ytimg.com/vi/sElE_BfQ67s/mqdefault.jpg"},
 {"id":"a20","name":"I.","artist":"Cigarettes After Sex","artistId":"r19","kind":"Album","image":"https://i.ytimg.com/vi/QI8VrXkffcg/mqdefault.jpg"},
 {"id":"a21","name":"Immunity","artist":"Clairo","artistId":"r20","kind":"Album","image":"https://i.ytimg.com/vi/L9l8zCOwEII/mqdefault.jpg"},
 {"id":"a22","name":"Single","artist":"Beabadoobee","artistId":"r21","kind":"Album","image":"https://i.ytimg.com/vi/C6CeA6vRtW4/mqdefault.jpg"},
 {"id":"a23","name":"Sunflower","artist":"Rex Orange County","artistId":"r22","kind":"Album","image":"https://i.ytimg.com/vi/V0X-SWiDr1g/mqdefault.jpg"},
 {"id":"a24","name":"Freudian","artist":"Daniel Caesar","artistId":"r23","kind":"Album","image":"https://i.ytimg.com/vi/hKgl5-lkT8U/mqdefault.jpg"},
 {"id":"a25","name":"Blonde","artist":"Frank Ocean","artistId":"r24","kind":"Album","image":"https://i.ytimg.com/vi/uzS3WG6__G4/mqdefault.jpg"},
 {"id":"a26","name":"SOS","artist":"SZA","artistId":"r25","kind":"Album","image":"https://i.ytimg.com/vi/LDY_XyxBu8A/mqdefault.jpg"},
 {"id":"a27","name":"Aashiqui 2","artist":"Arijit Singh","artistId":"r10","kind":"Album","image":"https://i.ytimg.com/vi/Umqb9KENgmk/mqdefault.jpg"},
 {"id":"a28","name":"Ae Dil Hai Mushkil","artist":"Arijit Singh","artistId":"r10","kind":"Album","image":"https://i.ytimg.com/vi/Q1STE4r4Yww/mqdefault.jpg"},
 {"id":"a29","name":"Bhediya","artist":"Arijit Singh","artistId":"r10","kind":"Album","image":"https://i.ytimg.com/vi/ElZfdU54Cp8/mqdefault.jpg"},
 {"id":"a30","name":"Dunki","artist":"Arijit Singh","artistId":"r10","kind":"Album","image":"https://i.ytimg.com/vi/1tsCjcq0G-U/mqdefault.jpg"},
 {"id":"a31","name":"Aashiqui 2","artist":"Shreya Ghoshal","artistId":"r26","kind":"Album","image":"https://i.ytimg.com/vi/1If9aw74Tj4/mqdefault.jpg"},
 {"id":"a32","name":"Kal Ho Naa Ho","artist":"Sonu Nigam","artistId":"r27","kind":"Album","image":"https://i.ytimg.com/vi/oq5Ocx_rEv8/mqdefault.jpg"},
 {"id":"a33","name":"Kuch Kuch Hota Hai","artist":"Udit Narayan, Alka Yagnik","artistId":"r28","kind":"Album","image":"https://i.ytimg.com/vi/bKZTnnFU9HA/mqdefault.jpg"},
 {"id":"a34","name":"Woh Kaun Thi","artist":"Lata Mangeshkar","artistId":"r29","kind":"Album","image":"https://i.ytimg.com/vi/g3S0MklEHy8/mqdefault.jpg"},
 {"id":"a35","name":"Aradhana","artist":"Kishore Kumar","artistId":"r30","kind":"Album","image":"https://i.ytimg.com/vi/RVeLrwoB_xw/mqdefault.jpg"},
 {"id":"a36","name":"The Train","artist":"Mohammed Rafi","artistId":"r31","kind":"Album","image":"https://i.ytimg.com/vi/Xsn0QjMN3fM/mqdefault.jpg"},
 {"id":"a37","name":"Rockstar","artist":"A.R. Rahman","artistId":"r32","kind":"Album","image":"https://i.ytimg.com/vi/T94PHkuydcw/mqdefault.jpg"},
 {"id":"a38","name":"Jab We Met","artist":"Mohit Chauhan","artistId":"r33","kind":"Album","image":"https://i.ytimg.com/vi/Cb6wuzOurPc/mqdefault.jpg"},
 {"id":"a39","name":"Badlapur","artist":"Atif Aslam","artistId":"r34","kind":"Album","image":"https://i.ytimg.com/vi/IGCKGFWJlgw/mqdefault.jpg"},
 {"id":"a40","name":"Shershaah","artist":"Jubin Nautiyal","artistId":"r35","kind":"Album","image":"https://i.ytimg.com/vi/gvyUuxdRdR4/mqdefault.jpg"},
 {"id":"a41","name":"Shershaah","artist":"B Praak","artistId":"r36","kind":"Album","image":"https://i.ytimg.com/vi/V7LwfY5U5WI/mqdefault.jpg"},
 {"id":"a42","name":"Single","artist":"Badshah","artistId":"r37","kind":"Album","image":"https://i.ytimg.com/vi/SD4Z8dlZPd8/mqdefault.jpg"},
 {"id":"a43","name":"Satyameva Jayate","artist":"Neha Kakkar","artistId":"r38","kind":"Album","image":"https://i.ytimg.com/vi/n2u81Ujc93g/mqdefault.jpg"},
 {"id":"a44","name":"Single","artist":"Honey Singh","artistId":"r39","kind":"Album","image":"https://i.ytimg.com/vi/NbyHNASFi6U/mqdefault.jpg"},
 {"id":"a45","name":"Singh Is Kinng","artist":"Rahat Fateh Ali Khan, Shreya Ghoshal","artistId":"r40","kind":"Album","image":"https://i.ytimg.com/vi/CWfCp96-yck/mqdefault.jpg"},
 {"id":"a46","name":"Agneepath","artist":"Sonu Nigam","artistId":"r27","kind":"Album","image":"https://i.ytimg.com/vi/7Vj6c9vDrgE/mqdefault.jpg"},
 {"id":"a47","name":"Uptown Special","artist":"Mark Ronson","artistId":"r41","kind":"Album","image":"https://i.ytimg.com/vi/7Ya2U8XN_Zw/mqdefault.jpg"},
 {"id":"a48","name":"True","artist":"Avicii","artistId":"r42","kind":"Album","image":"https://i.ytimg.com/vi/IcrbM1l_BoI/mqdefault.jpg"},
 {"id":"a49","name":"Nothing but the Beat","artist":"David Guetta","artistId":"r43","kind":"Album","image":"https://i.ytimg.com/vi/JRfuAukYTKg/mqdefault.jpg"},
 {"id":"a50","name":"Single","artist":"Calvin Harris","artistId":"r44","kind":"Album","image":"https://i.ytimg.com/vi/kOkQ4T5WO9E/mqdefault.jpg"},
 {"id":"a51","name":"Collage","artist":"The Chainsmokers","artistId":"r45","kind":"Album","image":"https://i.ytimg.com/vi/0zGcUoRlhmw/mqdefault.jpg"},
 {"id":"a52","name":"Different World","artist":"Alan Walker","artistId":"r46","kind":"Album","image":"https://i.ytimg.com/vi/psn_rs_a5O0/mqdefault.jpg"},
 {"id":"a53","name":"Gold Skies","artist":"Martin Garrix","artistId":"r47","kind":"Album","image":"https://i.ytimg.com/vi/IPYTxAHeR_o/mqdefault.jpg"},
 {"id":"a54","name":"The Fame","artist":"Lady Gaga","artistId":"r48","kind":"Album","image":"https://i.ytimg.com/vi/2Abk1jAONjw/mqdefault.jpg"},
 {"id":"a55","name":"The E.N.D.","artist":"Black Eyed Peas","artistId":"r49","kind":"Album","image":"https://i.ytimg.com/vi/uSD4vsh1zDA/mqdefault.jpg"},
 {"id":"a56","name":"PSY 6 (Six Rules), Part 1","artist":"PSY","artistId":"r50","kind":"Album","image":"https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg"},
 {"id":"a57","name":"Single","artist":"Diljit Dosanjh","artistId":"r11","kind":"Album","image":"https://i.ytimg.com/vi/GVhmynWOPoM/mqdefault.jpg"},
 {"id":"a58","name":"Global Warming: Meltdown","artist":"Pitbull","artistId":"r51","kind":"Album","image":"https://i.ytimg.com/vi/zHESy8XsJPs/mqdefault.jpg"},
 {"id":"a59","name":"21","artist":"Adele","artistId":"r4","kind":"Album","image":"https://i.ytimg.com/vi/hLQl3WQQoQ0/mqdefault.jpg"},
 {"id":"a60","name":"Love in the Future","artist":"John Legend","artistId":"r52","kind":"Album","image":"https://i.ytimg.com/vi/450p7goxZqg/mqdefault.jpg"},
 {"id":"a61","name":"Unorthodox Jukebox","artist":"Bruno Mars","artistId":"r5","kind":"Album","image":"https://i.ytimg.com/vi/ekzHIouo8Q4/mqdefault.jpg"},
 {"id":"a62","name":"x","artist":"Ed Sheeran","artistId":"r1","kind":"Album","image":"https://i.ytimg.com/vi/WpyfrixXBqU/mqdefault.jpg"},
 {"id":"a63","name":"The Twilight Saga: Breaking Dawn – Part 1","artist":"Christina Perri","artistId":"r53","kind":"Album","image":"https://i.ytimg.com/vi/Bxdx9Exb3xk/mqdefault.jpg"},
 {"id":"a64","name":"8 Mile","artist":"Eminem","artistId":"r54","kind":"Album","image":"https://i.ytimg.com/vi/xFYQQPAOz7Y/mqdefault.jpg"},
 {"id":"a65","name":"Graduation","artist":"Kanye West","artistId":"r55","kind":"Album","image":"https://i.ytimg.com/vi/PsO6ZnUZI0g/mqdefault.jpg"},
 {"id":"a66","name":"Meteora","artist":"Linkin Park","artistId":"r56","kind":"Album","image":"https://i.ytimg.com/vi/kXYiU_JCYtU/mqdefault.jpg"},
 {"id":"a67","name":"Evolve","artist":"Imagine Dragons","artistId":"r57","kind":"Album","image":"https://i.ytimg.com/vi/7wtfhZwyrcc/mqdefault.jpg"},
 {"id":"a68","name":"American Beauty/American Psycho","artist":"Fall Out Boy","artistId":"r58","kind":"Album","image":"https://i.ytimg.com/vi/LBr7kECsjcQ/mqdefault.jpg"},
 {"id":"a69","name":"DAMN.","artist":"Kendrick Lamar","artistId":"r59","kind":"Album","image":"https://i.ytimg.com/vi/tvTRZJ-4EyI/mqdefault.jpg"},
 {"id":"a70","name":"Grand Champ","artist":"DMX","artistId":"r60","kind":"Album","image":"https://i.ytimg.com/vi/fGx6K90TmCI/mqdefault.jpg"},
 {"id":"a71","name":"Bhaag Milkha Bhaag","artist":"Siddharth Mahadevan","artistId":"r61","kind":"Album","image":"https://i.ytimg.com/vi/YXxhtCtI55c/mqdefault.jpg"},
 {"id":"a72","name":"Sultan","artist":"Sukhwinder Singh, Shadab Faridi","artistId":"r62","kind":"Album","image":"https://i.ytimg.com/vi/abiL84EAWSY/mqdefault.jpg"},
 {"id":"a73","name":"Bajirao Mastani","artist":"Ajay-Atul","artistId":"r63","kind":"Album","image":"https://i.ytimg.com/vi/sRlA7JWTj04/mqdefault.jpg"},
 {"id":"a74","name":"Bangarang","artist":"Skrillex","artistId":"r64","kind":"Album","image":"https://i.ytimg.com/vi/cR2XilcGYOo/mqdefault.jpg"},
 {"id":"a75","name":"Good Girl Gone Bad","artist":"Rihanna","artistId":"r65","kind":"Album","image":"https://i.ytimg.com/vi/yd8jh9QYfEs/mqdefault.jpg"},
 {"id":"a76","name":"Inception","artist":"Hans Zimmer","artistId":"r66","kind":"Album","image":"https://i.ytimg.com/vi/c56t7upa8Bk/mqdefault.jpg"},
 {"id":"a77","name":"In a Time Lapse","artist":"Ludovico Einaudi","artistId":"r67","kind":"Album","image":"https://i.ytimg.com/vi/1e9B31FLT-s/mqdefault.jpg"},
 {"id":"a78","name":"First Love","artist":"Yiruma","artistId":"r68","kind":"Album","image":"https://i.ytimg.com/vi/7maJOI3QMu0/mqdefault.jpg"},
 {"id":"a79","name":"The Blue Notebooks","artist":"Max Richter","artistId":"r69","kind":"Album","image":"https://i.ytimg.com/vi/InyT9Gyoz_o/mqdefault.jpg"},
 {"id":"a80","name":"Migration","artist":"Bonobo","artistId":"r70","kind":"Album","image":"https://i.ytimg.com/vi/S0Q4gqBUs7c/mqdefault.jpg"},
 {"id":"a81","name":"Awake","artist":"Tycho","artistId":"r71","kind":"Album","image":"https://i.ytimg.com/vi/W8VdVY8diqs/mqdefault.jpg"},
 {"id":"a82","name":"Apollo: Atmospheres and Soundtracks","artist":"Brian Eno","artistId":"r72","kind":"Album","image":"https://i.ytimg.com/vi/OlaTeXX3uH8/mqdefault.jpg"},
 {"id":"a83","name":"Bombay","artist":"A.R. Rahman","artistId":"r32","kind":"Album","image":"https://i.ytimg.com/vi/18GFDP5bLLs/mqdefault.jpg"},
 {"id":"a84","name":"Samurai Champloo Music Record: Departure","artist":"Nujabes","artistId":"r15","kind":"Album","image":"https://i.ytimg.com/vi/qYcoJpqCha4/mqdefault.jpg"},
 {"id":"a85","name":"Living Room Songs","artist":"Ólafur Arnalds","artistId":"r73","kind":"Album","image":"https://i.ytimg.com/vi/0kYc55bXJFI/mqdefault.jpg"},
 {"id":"a86","name":"Interstellar","artist":"Hans Zimmer","artistId":"r66","kind":"Album","image":"https://i.ytimg.com/vi/JuSsvM8B4Jc/mqdefault.jpg"},
 {"id":"a87","name":"Kiasmos","artist":"Kiasmos","artistId":"r74","kind":"Album","image":"https://i.ytimg.com/vi/sfyyHlRQ_c0/mqdefault.jpg"},
 {"id":"a88","name":"Solipsism","artist":"Joep Beving","artistId":"r75","kind":"Album","image":"https://i.ytimg.com/vi/ghIiUJviN6w/mqdefault.jpg"},
 {"id":"a89","name":"A Night at the Opera","artist":"Queen","artistId":"r76","kind":"Album","image":"https://i.ytimg.com/vi/fJ9rUzIMcZQ/mqdefault.jpg"},
 {"id":"a90","name":"Jazz","artist":"Queen","artistId":"r76","kind":"Album","image":"https://i.ytimg.com/vi/HgzGwKwLmgM/mqdefault.jpg"},
 {"id":"a91","name":"News of the World","artist":"Queen","artistId":"r76","kind":"Album","image":"https://i.ytimg.com/vi/-tJYN-eG1zk/mqdefault.jpg"},
 {"id":"a92","name":"Led Zeppelin IV","artist":"Led Zeppelin","artistId":"r77","kind":"Album","image":"https://i.ytimg.com/vi/QkF3oxziUI4/mqdefault.jpg"},
 {"id":"a93","name":"The Wall","artist":"Pink Floyd","artistId":"r78","kind":"Album","image":"https://i.ytimg.com/vi/HrxX9TBj2zY/mqdefault.jpg"},
 {"id":"a94","name":"Hotel California","artist":"Eagles","artistId":"r79","kind":"Album","image":"https://i.ytimg.com/vi/dLl4PZtxia8/mqdefault.jpg"},
 {"id":"a95","name":"Escape","artist":"Journey","artistId":"r80","kind":"Album","image":"https://i.ytimg.com/vi/1k8craCGpgs/mqdefault.jpg"},
 {"id":"a96","name":"Slippery When Wet","artist":"Bon Jovi","artistId":"r81","kind":"Album","image":"https://i.ytimg.com/vi/lDK9QqIzhwk/mqdefault.jpg"},
 {"id":"a97","name":"Appetite for Destruction","artist":"Guns N' Roses","artistId":"r82","kind":"Album","image":"https://i.ytimg.com/vi/1w7OgIMMRc4/mqdefault.jpg"},
 {"id":"a98","name":"Nevermind","artist":"Nirvana","artistId":"r83","kind":"Album","image":"https://i.ytimg.com/vi/hTWKbfoikeg/mqdefault.jpg"},
 {"id":"a99","name":"Hybrid Theory","artist":"Linkin Park","artistId":"r56","kind":"Album","image":"https://i.ytimg.com/vi/eVTXPUF4Oz4/mqdefault.jpg"},
 {"id":"a100","name":"American Idiot","artist":"Green Day","artistId":"r84","kind":"Album","image":"https://i.ytimg.com/vi/hBvJyi3fbtA/mqdefault.jpg"},
 {"id":"a101","name":"Single","artist":"The Beatles","artistId":"r85","kind":"Album","image":"https://i.ytimg.com/vi/A_MjCqQoLLA/mqdefault.jpg"},
 {"id":"a102","name":"Back in Black","artist":"AC/DC","artistId":"r86","kind":"Album","image":"https://i.ytimg.com/vi/pAgnJDJN4VA/mqdefault.jpg"},
 {"id":"a103","name":"Metallica","artist":"Metallica","artistId":"r87","kind":"Album","image":"https://i.ytimg.com/vi/tAGnKpE4NCI/mqdefault.jpg"},
 {"id":"a104","name":"Viva la Vida or Death and All His Friends","artist":"Coldplay","artistId":"r9","kind":"Album","image":"https://i.ytimg.com/vi/dvgZkm1xWPE/mqdefault.jpg"},
 {"id":"a105","name":"Scorpion","artist":"Drake","artistId":"r88","kind":"Album","image":"https://i.ytimg.com/vi/1gU-ELcGGqg/mqdefault.jpg"},
 {"id":"a106","name":"Birds in the Trap Sing McKnight","artist":"Travis Scott","artistId":"r89","kind":"Album","image":"https://i.ytimg.com/vi/Dst9gZkq1a8/mqdefault.jpg"},
 {"id":"a107","name":"beerbongs & bentleys","artist":"Post Malone","artistId":"r8","kind":"Album","image":"https://i.ytimg.com/vi/UceaB4D0jpo/mqdefault.jpg"},
 {"id":"a108","name":"Get Rich or Die Tryin'","artist":"50 Cent","artistId":"r90","kind":"Album","image":"https://i.ytimg.com/vi/5qm8PH4xAss/mqdefault.jpg"},
 {"id":"a109","name":"2001","artist":"Dr. Dre","artistId":"r91","kind":"Album","image":"https://i.ytimg.com/vi/QZXc39hT8t4/mqdefault.jpg"},
 {"id":"a110","name":"Life After Death","artist":"The Notorious B.I.G.","artistId":"r92","kind":"Album","image":"https://i.ytimg.com/vi/eaPzCHEQExs/mqdefault.jpg"},
 {"id":"a111","name":"Greatest Hits","artist":"2Pac","artistId":"r93","kind":"Album","image":"https://i.ytimg.com/vi/eXvBjCO19QY/mqdefault.jpg"},
 {"id":"a112","name":"Gully Boy","artist":"DIVINE","artistId":"r94","kind":"Album","image":"https://i.ytimg.com/vi/pGmbUdf6lEM/mqdefault.jpg"},
 {"id":"a113","name":"International Villager","artist":"Honey Singh","artistId":"r39","kind":"Album","image":"https://i.ytimg.com/vi/iX4qQlm-0NY/mqdefault.jpg"},
 {"id":"a114","name":"Hozier","artist":"Hozier","artistId":"r95","kind":"Album","image":"https://i.ytimg.com/vi/PVjiKRfKpPI/mqdefault.jpg"},
 {"id":"a115","name":"I Love You.","artist":"The Neighbourhood","artistId":"r96","kind":"Album","image":"https://i.ytimg.com/vi/GCdwKhTtNNw/mqdefault.jpg"},
 {"id":"a116","name":"AM","artist":"Arctic Monkeys","artistId":"r97","kind":"Album","image":"https://i.ytimg.com/vi/bpOSxM0rNPM/mqdefault.jpg"},
 {"id":"a117","name":"Rumours","artist":"Fleetwood Mac","artistId":"r98","kind":"Album","image":"https://i.ytimg.com/vi/PgagPdVM7bk/mqdefault.jpg"},
 {"id":"a118","name":"For Emma, Forever Ago","artist":"Bon Iver","artistId":"r99","kind":"Album","image":"https://i.ytimg.com/vi/95FyXUHv8hk/mqdefault.jpg"},
 {"id":"a119","name":"Babel","artist":"Mumford & Sons","artistId":"r100","kind":"Album","image":"https://i.ytimg.com/vi/rGKfrgqWcv0/mqdefault.jpg"},
 {"id":"a120","name":"My Head Is an Animal","artist":"Of Monsters and Men","artistId":"r101","kind":"Album","image":"https://i.ytimg.com/vi/_adqP8Ks4iU/mqdefault.jpg"},
 {"id":"a121","name":"Grace","artist":"Jeff Buckley","artistId":"r102","kind":"Album","image":"https://i.ytimg.com/vi/01bTOqDPmxE/mqdefault.jpg"},
 {"id":"a122","name":"Everybody Else Is Doing It, So Why Can't We?","artist":"The Cranberries","artistId":"r103","kind":"Album","image":"https://i.ytimg.com/vi/G6Kspj3OO0s/mqdefault.jpg"},
 {"id":"a123","name":"cold/mess","artist":"Prateek Kuhad","artistId":"r104","kind":"Album","image":"https://i.ytimg.com/vi/Il7Nv270zNk/mqdefault.jpg"},
 {"id":"a124","name":"Single","artist":"Anuv Jain","artistId":"r105","kind":"Album","image":"https://i.ytimg.com/vi/gJLVTKhTnog/mqdefault.jpg"},
 {"id":"a125","name":"Single","artist":"Ritviz","artistId":"r106","kind":"Album","image":"https://i.ytimg.com/vi/v2-9rIL_f4w/mqdefault.jpg"},
 {"id":"a126","name":"GOAT","artist":"Diljit Dosanjh","artistId":"r11","kind":"Album","image":"https://i.ytimg.com/vi/dCmp56tSSmA/mqdefault.jpg"},
 {"id":"a127","name":"Udta Punjab","artist":"Diljit Dosanjh","artistId":"r11","kind":"Album","image":"https://i.ytimg.com/vi/EZh7my_RASk/mqdefault.jpg"},
 {"id":"a128","name":"Single","artist":"Sidhu Moose Wala","artistId":"r107","kind":"Album","image":"https://i.ytimg.com/vi/H1Cxq1MFCuo/mqdefault.jpg"},
 {"id":"a129","name":"Legend","artist":"Sidhu Moose Wala","artistId":"r107","kind":"Album","image":"https://i.ytimg.com/vi/YZAFd9o3RYQ/mqdefault.jpg"},
 {"id":"a130","name":"Single","artist":"Karan Aujla","artistId":"r108","kind":"Album","image":"https://i.ytimg.com/vi/cWMxCE2HTag/mqdefault.jpg"},
 {"id":"a131","name":"Romeo","artist":"Jazzy B","artistId":"r109","kind":"Album","image":"https://i.ytimg.com/vi/vVkPlzc5nAA/mqdefault.jpg"},
 {"id":"a132","name":"Qismat","artist":"Ammy Virk","artistId":"r110","kind":"Album","image":"https://i.ytimg.com/vi/Mvj-uMZ0fU4/mqdefault.jpg"},
 {"id":"a133","name":"Millennium","artist":"Backstreet Boys","artistId":"r111","kind":"Album","image":"https://i.ytimg.com/vi/z6Wq59qrdB0/mqdefault.jpg"},
 {"id":"a134","name":"No Strings Attached","artist":"*NSYNC","artistId":"r112","kind":"Album","image":"https://i.ytimg.com/vi/C27NShgTQE4/mqdefault.jpg"},
 {"id":"a135","name":"...Baby One More Time","artist":"Britney Spears","artistId":"r113","kind":"Album","image":"https://i.ytimg.com/vi/C-u5WLJ9Yk4/mqdefault.jpg"},
 {"id":"a136","name":"In the Zone","artist":"Britney Spears","artistId":"r113","kind":"Album","image":"https://i.ytimg.com/vi/LOZuxwVk7TU/mqdefault.jpg"},
 {"id":"a137","name":"Speakerboxxx/The Love Below","artist":"Outkast","artistId":"r114","kind":"Album","image":"https://i.ytimg.com/vi/PWgvGjAhvIw/mqdefault.jpg"},
 {"id":"a138","name":"Confessions","artist":"Usher","artistId":"r115","kind":"Album","image":"https://i.ytimg.com/vi/GxBSyx85Kp8/mqdefault.jpg"},
 {"id":"a139","name":"The Trinity","artist":"Sean Paul","artistId":"r116","kind":"Album","image":"https://i.ytimg.com/vi/dW2MmuA1nI4/mqdefault.jpg"},
 {"id":"a140","name":"Oral Fixation, Vol. 2","artist":"Shakira","artistId":"r117","kind":"Album","image":"https://i.ytimg.com/vi/DUT5rEU6pqM/mqdefault.jpg"},
 {"id":"a141","name":"Freedom","artist":"Akon","artistId":"r118","kind":"Album","image":"https://i.ytimg.com/vi/vIaH35-MLsk/mqdefault.jpg"},
 {"id":"a142","name":"Sean Kingston","artist":"Sean Kingston","artistId":"r119","kind":"Album","image":"https://i.ytimg.com/vi/MrTz5xjmso4/mqdefault.jpg"},
 {"id":"a143","name":"A Rush of Blood to the Head","artist":"Coldplay","artistId":"r9","kind":"Album","image":"https://i.ytimg.com/vi/d020hcWA_Wg/mqdefault.jpg"},
 {"id":"a144","name":"The Eminem Show","artist":"Eminem","artistId":"r54","kind":"Album","image":"https://i.ytimg.com/vi/YVkUvmDQ3HY/mqdefault.jpg"},
 {"id":"a145","name":"Bunty Aur Babli","artist":"Alisha Chinai, Shankar Mahadevan","artistId":"r120","kind":"Album","image":"https://i.ytimg.com/vi/plUxChXs3w8/mqdefault.jpg"},
 {"id":"a146","name":"Ra.One","artist":"Akon","artistId":"r118","kind":"Album","image":"https://i.ytimg.com/vi/T2fqkODA3wg/mqdefault.jpg"},
 {"id":"a147","name":"Bodyguard","artist":"Shreya Ghoshal","artistId":"r26","kind":"Album","image":"https://i.ytimg.com/vi/ERiB-3wZaNw/mqdefault.jpg"},
 {"id":"a148","name":"Once Upon a Time in Mumbaai","artist":"Mohit Chauhan","artistId":"r33","kind":"Album","image":"https://i.ytimg.com/vi/D8XFTglfSMg/mqdefault.jpg"},
 {"id":"a149","name":"Dilwale Dulhania Le Jayenge","artist":"Kumar Sanu, Lata Mangeshkar","artistId":"r121","kind":"Album","image":"https://i.ytimg.com/vi/cNV5hLSa9H8/mqdefault.jpg"},
 {"id":"a150","name":"Jo Jeeta Wohi Sikandar","artist":"Udit Narayan, Sadhana Sargam","artistId":"r28","kind":"Album","image":"https://i.ytimg.com/vi/ZYotlBxpM3Q/mqdefault.jpg"},
 {"id":"a151","name":"Kaho Naa Pyaar Hai","artist":"Udit Narayan","artistId":"r28","kind":"Album","image":"https://i.ytimg.com/vi/ewlzLEDkl28/mqdefault.jpg"},
];
const mixes=[
 {"id":"p0","name":"Top Hits","kind":"Playlist","image":"https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg","ids":["ytfHI8X4OXluQ","ytJGwWNGJdvx8","ytTUVcZfQe-Kw","ytH5v3kku4y6Q","ytYQHsXMglC9A","ytLjhCEhWiKXk","ytic8j13piAhQ","ytDyDfgMOUjCI","ytpQV0WEdT_OE","ytyKNxeF4KMsY","ytBddP6PYo2gs","yt3K66ntQkJko","ytvX2cDW8LUWk","yt6RrEQJNZwPQ","ytNgsWGfUlwJI"]},
 {"id":"p1","name":"Lofi & Chill","kind":"Playlist","image":"https://i.ytimg.com/vi/pQV0WEdT_OE/mqdefault.jpg","ids":["ytpQV0WEdT_OE","ytNgsWGfUlwJI","ythQ5x8pHoIPA","ytLkhPi6J5Xg0","ytB1ElJGOfUuc","ytqnFcVpItds4","ytjJPMnTXl63E","ytsElE_BfQ67s","ytQI8VrXkffcg","ytL9l8zCOwEII","ytC6CeA6vRtW4","ytV0X-SWiDr1g","ythKgl5-lkT8U","ytuzS3WG6__G4","ytLDY_XyxBu8A","ytqYcoJpqCha4"]},
 {"id":"p2","name":"Bollywood Hits","kind":"Playlist","image":"https://i.ytimg.com/vi/BddP6PYo2gs/mqdefault.jpg","ids":["ytBddP6PYo2gs","ytUmqb9KENgmk","ytQ1STE4r4Yww","ytdXKrpx6cZQg","ytElZfdU54Cp8","yt1tsCjcq0G-U","yt1If9aw74Tj4","ytoq5Ocx_rEv8","ytbKZTnnFU9HA","ytg3S0MklEHy8","ytRVeLrwoB_xw","ytXsn0QjMN3fM","ytT94PHkuydcw","ytCb6wuzOurPc","ytIGCKGFWJlgw","ytgvyUuxdRdR4","ytV7LwfY5U5WI","ytSD4Z8dlZPd8","ytn2u81Ujc93g","ytNbyHNASFi6U","ytCWfCp96-yck","yt7Vj6c9vDrgE"]},
 {"id":"p3","name":"Party Anthems","kind":"Playlist","image":"https://i.ytimg.com/vi/TUVcZfQe-Kw/mqdefault.jpg","ids":["ytTUVcZfQe-Kw","ytSD4Z8dlZPd8","ytn2u81Ujc93g","ytNbyHNASFi6U","yt7Ya2U8XN_Zw","ytoygrmJFKYZY","ytIcrbM1l_BoI","ytJRfuAukYTKg","ytkOkQ4T5WO9E","yt0zGcUoRlhmw","ytpsn_rs_a5O0","ytIPYTxAHeR_o","yt2Abk1jAONjw","ytuSD4vsh1zDA","yt9bZkp7q19f0","ytGVhmynWOPoM","ytzHESy8XsJPs"]},
 {"id":"p4","name":"Romantic Songs","kind":"Playlist","image":"https://i.ytimg.com/vi/LjhCEhWiKXk/mqdefault.jpg","ids":["ytLjhCEhWiKXk","ytBddP6PYo2gs","yt3K66ntQkJko","ytNgsWGfUlwJI","ytqnFcVpItds4","ythKgl5-lkT8U","ytUmqb9KENgmk","ytQ1STE4r4Yww","ytElZfdU54Cp8","yt1tsCjcq0G-U","yt1If9aw74Tj4","ytT94PHkuydcw","ytCb6wuzOurPc","ytIGCKGFWJlgw","ytgvyUuxdRdR4","ytV7LwfY5U5WI","ytCWfCp96-yck","yt7Vj6c9vDrgE","ythLQl3WQQoQ0","yt2Vv-BfVoq4g","yt450p7goxZqg","ytekzHIouo8Q4","ytWpyfrixXBqU","yt-BjZmE2gtdo","ytBxdx9Exb3xk"]},
 {"id":"p5","name":"Workout","kind":"Playlist","image":"https://i.ytimg.com/vi/fHI8X4OXluQ/mqdefault.jpg","ids":["ytfHI8X4OXluQ","ytxFYQQPAOz7Y","ytPsO6ZnUZI0g","ytkXYiU_JCYtU","yt7wtfhZwyrcc","yt4AqjqOqNrjw","ytLBr7kECsjcQ","yttvTRZJ-4EyI","ytfGx6K90TmCI","ytYXxhtCtI55c","ytabiL84EAWSY","ytsRlA7JWTj04","ytcR2XilcGYOo","ytyd8jh9QYfEs"]},
 {"id":"p6","name":"Focus & Instrumental","kind":"Playlist","image":"https://i.ytimg.com/vi/c56t7upa8Bk/mqdefault.jpg","ids":["ytc56t7upa8Bk","yt1e9B31FLT-s","yt7maJOI3QMu0","ytInyT9Gyoz_o","ytS0Q4gqBUs7c","ytW8VdVY8diqs","ytOlaTeXX3uH8","yt18GFDP5bLLs","ytqYcoJpqCha4","yt0kYc55bXJFI","ytJuSsvM8B4Jc","ytsfyyHlRQ_c0","ytghIiUJviN6w"]},
 {"id":"p7","name":"Rock Classics","kind":"Playlist","image":"https://i.ytimg.com/vi/kXYiU_JCYtU/mqdefault.jpg","ids":["ytkXYiU_JCYtU","ytfJ9rUzIMcZQ","ytHgzGwKwLmgM","yt-tJYN-eG1zk","ytQkF3oxziUI4","ytHrxX9TBj2zY","yt7f3EGjRxxNI","ytdLl4PZtxia8","yt1k8craCGpgs","ytlDK9QqIzhwk","yt1w7OgIMMRc4","ythTWKbfoikeg","yteVTXPUF4Oz4","ythBvJyi3fbtA","ytA_MjCqQoLLA","ytpAgnJDJN4VA","yttAGnKpE4NCI","ytdvgZkm1xWPE"]},
 {"id":"p8","name":"Hip-Hop & Rap","kind":"Playlist","image":"https://i.ytimg.com/vi/xFYQQPAOz7Y/mqdefault.jpg","ids":["ytxFYQQPAOz7Y","ytPsO6ZnUZI0g","yttvTRZJ-4EyI","ytfGx6K90TmCI","yt1gU-ELcGGqg","ytDst9gZkq1a8","ytUceaB4D0jpo","yt5qm8PH4xAss","ytQZXc39hT8t4","yteaPzCHEQExs","yteXvBjCO19QY","ytpGmbUdf6lEM","ytiX4qQlm-0NY","ytbdesdebUFLE"]},
 {"id":"p9","name":"Indie & Acoustic","kind":"Playlist","image":"https://i.ytimg.com/vi/yKNxeF4KMsY/mqdefault.jpg","ids":["ytyKNxeF4KMsY","ytsElE_BfQ67s","ytL9l8zCOwEII","ytC6CeA6vRtW4","ytV0X-SWiDr1g","ytPVjiKRfKpPI","ytGCdwKhTtNNw","ytbpOSxM0rNPM","ytPgagPdVM7bk","yt95FyXUHv8hk","ytrGKfrgqWcv0","yt_adqP8Ks4iU","yt01bTOqDPmxE","ytG6Kspj3OO0s","ytIl7Nv270zNk","ytgJLVTKhTnog","ytv2-9rIL_f4w"]},
 {"id":"p10","name":"Punjabi Hits","kind":"Playlist","image":"https://i.ytimg.com/vi/3K66ntQkJko/mqdefault.jpg","ids":["yt3K66ntQkJko","ytvX2cDW8LUWk","yt6RrEQJNZwPQ","ytGVhmynWOPoM","ytdCmp56tSSmA","ytEZh7my_RASk","ytcqP8I5aaud8","ytmZQH8CPQ-wo","ytDAqxAqq_jhg","ytH1Cxq1MFCuo","ytYZAFd9o3RYQ","ytcWMxCE2HTag","ytwequHd_6Dvw","ytvVkPlzc5nAA","ytMvj-uMZ0fU4"]},
 {"id":"p11","name":"Throwback 2000s","kind":"Playlist","image":"https://i.ytimg.com/vi/Umqb9KENgmk/mqdefault.jpg","ids":["ytUmqb9KENgmk","ytoq5Ocx_rEv8","ytbKZTnnFU9HA","ytuSD4vsh1zDA","yteVTXPUF4Oz4","ythBvJyi3fbtA","ytvVkPlzc5nAA","ytz6Wq59qrdB0","ytC27NShgTQE4","ytC-u5WLJ9Yk4","ytLOZuxwVk7TU","ytPWgvGjAhvIw","ytGxBSyx85Kp8","ytdW2MmuA1nI4","ytDUT5rEU6pqM","ytCvBfHwUxHIk","yt4m48GqaOz90","ytvIaH35-MLsk","ytMrTz5xjmso4","ytd020hcWA_Wg","ytYVkUvmDQ3HY","ytplUxChXs3w8","ytT2fqkODA3wg","ytERiB-3wZaNw","ytD8XFTglfSMg","ytcNV5hLSa9H8","ytZYotlBxpM3Q","ytewlzLEDkl28"]},
];
const moodMixes=[
 {"id":"p-mood-party","name":"Party","kind":"Playlist","description":"Dance hits from Bollywood, Punjabi pop and international clubs.","image":"https://i.ytimg.com/vi/7Ya2U8XN_Zw/mqdefault.jpg","ids":["yt7Ya2U8XN_Zw","ytT2fqkODA3wg","ytTUVcZfQe-Kw","ytGVhmynWOPoM","ytdW2MmuA1nI4","ytn2u81Ujc93g","ytoygrmJFKYZY","ytvVkPlzc5nAA","yt2Abk1jAONjw","ytplUxChXs3w8","ytGxBSyx85Kp8","ytSD4Z8dlZPd8","ytyd8jh9QYfEs","ytbdesdebUFLE","ytDUT5rEU6pqM","ytuSD4vsh1zDA","ytNbyHNASFi6U","yt9bZkp7q19f0","ytzHESy8XsJPs","ytcWMxCE2HTag","ytPWgvGjAhvIw","ytLOZuxwVk7TU","ytewlzLEDkl28","yt0zGcUoRlhmw","yt4m48GqaOz90","ytkOkQ4T5WO9E","ytIPYTxAHeR_o","ytv2-9rIL_f4w","ytC27NShgTQE4","yt5qm8PH4xAss"]},
 {"id":"p-mood-road-trip","name":"Road Trip","kind":"Playlist","description":"Windows down, with Hindi favourites and rock sing-alongs for the open road.","image":"https://i.ytimg.com/vi/IcrbM1l_BoI/mqdefault.jpg","ids":["ytIcrbM1l_BoI","ytCb6wuzOurPc","ytfHI8X4OXluQ","ytRVeLrwoB_xw","ytdvgZkm1xWPE","ytmZQH8CPQ-wo","yt1k8craCGpgs","ytXsn0QjMN3fM","ytH5v3kku4y6Q","ytEZh7my_RASk","ytPgagPdVM7bk","ytHgzGwKwLmgM","ytElZfdU54Cp8","yt_adqP8Ks4iU","ytd020hcWA_Wg","ytV0X-SWiDr1g","ytdCmp56tSSmA","ytdLl4PZtxia8","ytz6Wq59qrdB0","ytyKNxeF4KMsY","yt1w7OgIMMRc4","ytrGKfrgqWcv0","ytic8j13piAhQ","ytgvyUuxdRdR4","ytlDK9QqIzhwk","ytA_MjCqQoLLA"]},
 {"id":"p-mood-workout","name":"Workout","kind":"Playlist","description":"Big beats, stadium rock and high-energy anthems.","image":"https://i.ytimg.com/vi/YXxhtCtI55c/mqdefault.jpg","ids":["ytYXxhtCtI55c","yt7wtfhZwyrcc","ytPsO6ZnUZI0g","ytabiL84EAWSY","ytLBr7kECsjcQ","ytxFYQQPAOz7Y","ytsRlA7JWTj04","ytcR2XilcGYOo","ytpAgnJDJN4VA","ytJRfuAukYTKg","yt-tJYN-eG1zk","yt4AqjqOqNrjw","yteVTXPUF4Oz4","ytkXYiU_JCYtU","ytIPYTxAHeR_o","ythTWKbfoikeg"]},
 {"id":"p-mood-chill","name":"Chill","kind":"Playlist","description":"Laid-back beats and mellow vocals for winding down.","image":"https://i.ytimg.com/vi/qYcoJpqCha4/mqdefault.jpg","ids":["ytqYcoJpqCha4","ytC6CeA6vRtW4","ytpQV0WEdT_OE","ythQ5x8pHoIPA","ythKgl5-lkT8U","ytuzS3WG6__G4","ytB1ElJGOfUuc","ytL9l8zCOwEII","ytLDY_XyxBu8A","ytQI8VrXkffcg","ytV0X-SWiDr1g","ytPgagPdVM7bk","ytsElE_BfQ67s","ytG6Kspj3OO0s","ytqnFcVpItds4","ytIl7Nv270zNk"]},
 {"id":"p-mood-focus","name":"Focus","kind":"Playlist","description":"Instrumental scores, soft piano and electronic rhythms for deep work.","image":"https://i.ytimg.com/vi/W8VdVY8diqs/mqdefault.jpg","ids":["ytW8VdVY8diqs","ytsfyyHlRQ_c0","yt7maJOI3QMu0","ytqYcoJpqCha4","ytJuSsvM8B4Jc","ytOlaTeXX3uH8","ytS0Q4gqBUs7c","yt0kYc55bXJFI","yt1e9B31FLT-s","yt18GFDP5bLLs","ytc56t7upa8Bk","ytghIiUJviN6w","ytB1ElJGOfUuc"]},
 {"id":"p-mood-romance","name":"Romance","kind":"Playlist","description":"Love songs for date night, from Hindi classics to acoustic pop.","image":"https://i.ytimg.com/vi/BddP6PYo2gs/mqdefault.jpg","ids":["ytBddP6PYo2gs","yt2Vv-BfVoq4g","ytgvyUuxdRdR4","ytWpyfrixXBqU","ytElZfdU54Cp8","yt3K66ntQkJko","ytIGCKGFWJlgw","ythKgl5-lkT8U","ytCb6wuzOurPc","yt450p7goxZqg","ytCWfCp96-yck","ytLjhCEhWiKXk","ytZYotlBxpM3Q","ytBxdx9Exb3xk","ytD8XFTglfSMg","ytcNV5hLSa9H8","ytg3S0MklEHy8","ytmZQH8CPQ-wo"]}
];
mixes.push(...moodMixes);
const dailySeeds=[0,22,44,66,88,110,132,154];
const daily=dailySeeds.map((index,i)=>{const seed=catalog[index];return {id:'d'+i,name:'Daily Mix '+(i+1),kind:'Playlist',seed:seed.id,offset:i,image:seed.image};});
const genres=[...new Set(catalog.map(t=>t.genre))];
const values=arr=>[...new Set(arr)];
const exclude=(arr,id)=>arr.filter(i=>i!==id);
const toggleIn=(arr,id)=>arr.includes(id)?exclude(arr,id):[id,...arr];
const shuffled=list=>{
  const a=[...list];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
};
// Visible and local signals only. A rotating, deterministic tie-break keeps the feed stable for the day.
function recommend(tracks,prefs,anchor,offset=0,period=1){
  const {likes=[],plays={},hidden=[],recent=[],omitted=[]}=prefs;
  const byId=new Map(tracks.map(t=>[t.id,t]));
  const genre=new Map(),artist=new Map();
  const artistKey=t=>t.artistId||t.artist?.toLowerCase();
  function signal(t,n){
    if(!t)return;
    const key=artistKey(t);
    if(key)artist.set(key,(artist.get(key)||0)+n);
    if(t.genre&&t.genre!=='Online')genre.set(t.genre,(genre.get(t.genre)||0)+n);
  }
  likes.forEach(id=>signal(byId.get(id),3));
  Object.entries(plays).forEach(([id,n])=>signal(byId.get(id),Math.min(4,n*.8)));
  recent.slice(0,8).forEach((id,i)=>signal(byId.get(id),2-i/4));
  hidden.forEach(id=>signal(byId.get(id),-2));
  const day=Math.floor(Date.now()/(86400000*period));
  const blocked=new Set([...hidden,...omitted,anchor?.id]);
  const related=new Set(anchor?mixes.filter(m=>m.ids.includes(anchor.id)).flatMap(m=>m.ids):[]);
  function score(t){
    const key=artistKey(t);
    let score=Math.min(7,genre.get(t.genre)||0)+Math.min(6,artist.get(key)||0);
    if(anchor){
      if(key&&key===artistKey(anchor))score+=9;
      if(t.genre&&t.genre!=='Online'&&anchor.genre===t.genre)score+=10;
      if(related.has(t.id))score+=5;
      if(t.bpm&&anchor.bpm)score+=Math.max(0,4-Math.abs(anchor.bpm-t.bpm)/6);
    }
    if(recent.slice(0,10).includes(t.id))score-=12;
    let seed=day+offset*97;
    for(const char of t.id)seed=Math.imul(seed^char.charCodeAt(0),16777619);
    return score+Math.sin(seed)*2;
  }
  return [...byId.values()].filter(t=>t.type==='Music'&&!blocked.has(t.id))
    .map(t=>[t.id,score(t)]).sort((a,b)=>b[1]-a[1]).map(pair=>pair[0]);
}
// Small local vocabulary for prompted mixes. No prompts leave the device.
function promptedMix(input,tracks,prefs){
  const q=String(input||'').toLowerCase(),keywords=q.match(/[a-z0-9]+/g)||[];
  const calm=/calm|mellow|quiet|chill|slow|relax|read|study|focus|sleep|rain|soft|morning/.test(q);
  const lively=/dance|party|workout|gym|running|run |upbeat|fast|energetic|energy/.test(q);
  const night=/night|drive|road|dark/.test(q);
  const bpm=Number((q.match(/(\d+)\s*bpm/)||[])[1]);
  const count=Math.min(32,Math.max(1,Number((q.match(/\b(\d{1,2})\b(?!\s*bpm)(?:\s+[a-z-]+){0,5}\s+(?:tracks|songs)\b/)||[])[1]||12)));
  const pool=recommend(tracks,prefs).map(id=>tracks.find(t=>t.id===id)).filter(Boolean);
  function score(t){
    const tempo=t.bpm||100;
    let value=(t.artist.toLowerCase().includes(q)||q.includes(t.artist.toLowerCase())?40:0)+(q.includes(t.genre.toLowerCase())?25:0);
    if(calm)value+=(114-tempo)/3;
    if(lively)value+=(tempo-89)/3;
    if(night&&['Pop','Party','Hip-Hop'].includes(t.genre))value+=8;
    if(bpm)value-=Math.abs(bpm-tempo)/2;
    if(/new|discover|unheard/.test(q)&&!(prefs.plays||{})[t.id])value+=12;
    if(/favou?rite|liked/.test(q)&&(prefs.likes||[]).includes(t.id))value+=20;
    const words=(t.name+' '+t.artist+' '+t.album+' '+t.genre).toLowerCase().split(/\s+/);
    return value+keywords.filter(k=>k.length>=4&&words.some(w=>w.includes(k))).length*4;
  }
  return pool.sort((a,b)=>score(b)-score(a)).slice(0,count).map(t=>t.id);
}

// Party metadata: track ID, language, intensity (1–3), and style codes. Keep row order stable for shared sets.
const partyTracks=[
  ["ytT2fqkODA3wg","h",3,"dt"],
  ["ytn2u81Ujc93g","h",3,"d"],
  ["ytplUxChXs3w8","h",3,"dt"],
  ["ytewlzLEDkl28","h",3,"dt"],
  ["ytsRlA7JWTj04","h",3,"d"],
  ["ytSD4Z8dlZPd8","h",3,"d"],
  ["ytbdesdebUFLE","h",3,"d"],
  ["ytNbyHNASFi6U","h",2,"dt"],
  ["ytv2-9rIL_f4w","h",2,"de"],
  ["ytpGmbUdf6lEM","h",3,"r"],
  ["ytXsn0QjMN3fM","h",1,"t"],
  ["ytRVeLrwoB_xw","h",1,"t"],
  ["ytbKZTnnFU9HA","h",1,"t"],
  ["ytBddP6PYo2gs","h",1,"d"],
  ["ytCb6wuzOurPc","h",1,"t"],
  ["ytGVhmynWOPoM","p",3,"d"],
  ["ytvVkPlzc5nAA","p",3,"dt"],
  ["ytcWMxCE2HTag","p",3,"d"],
  ["ytiX4qQlm-0NY","p",3,"drt"],
  ["ytdCmp56tSSmA","p",3,"dr"],
  ["ytcqP8I5aaud8","p",2,"r"],
  ["ytDAqxAqq_jhg","p",2,"r"],
  ["ytH1Cxq1MFCuo","p",2,"r"],
  ["ytwequHd_6Dvw","p",2,"d"],
  ["ytvX2cDW8LUWk","p",2,"d"],
  ["ytmZQH8CPQ-wo","p",1,"d"],
  ["yt6RrEQJNZwPQ","p",2,"r"],
  ["ytYZAFd9o3RYQ","p",2,"r"],
  ["yt7Ya2U8XN_Zw","e",3,"d"],
  ["ytTUVcZfQe-Kw","e",3,"d"],
  ["ytoygrmJFKYZY","e",3,"d"],
  ["yt2Abk1jAONjw","e",3,"dt"],
  ["ytuSD4vsh1zDA","e",3,"dt"],
  ["ytzHESy8XsJPs","e",3,"d"],
  ["ytyd8jh9QYfEs","e",3,"dt"],
  ["ytPWgvGjAhvIw","e",3,"dt"],
  ["ytGxBSyx85Kp8","e",3,"drt"],
  ["ytdW2MmuA1nI4","e",3,"dt"],
  ["ytDUT5rEU6pqM","e",3,"dt"],
  ["yt4m48GqaOz90","e",3,"det"],
  ["ytLOZuxwVk7TU","e",3,"dt"],
  ["ytC27NShgTQE4","e",3,"dt"],
  ["yt5qm8PH4xAss","e",3,"rt"],
  ["ytYVkUvmDQ3HY","e",3,"rt"],
  ["ytPsO6ZnUZI0g","e",3,"re"],
  ["ytJRfuAukYTKg","e",3,"e"],
  ["ytkOkQ4T5WO9E","e",3,"de"],
  ["ytIcrbM1l_BoI","e",3,"e"],
  ["ytfHI8X4OXluQ","e",3,"d"],
  ["ytJGwWNGJdvx8","e",2,"d"],
  ["yt0zGcUoRlhmw","e",2,"e"],
  ["ytpsn_rs_a5O0","e",2,"e"],
  ["ytCvBfHwUxHIk","e",2,"t"],
  ["ytvIaH35-MLsk","e",2,"dt"],
  ["ytC-u5WLJ9Yk4","e",2,"t"],
  ["ytz6Wq59qrdB0","e",1,"t"],
  ["ytMrTz5xjmso4","e",1,"t"],
  ["ytpQV0WEdT_OE","e",1,"d"],
  ["yt1gU-ELcGGqg","e",2,"r"]
];
const partyLanguages={h:'Hindi',p:'Punjabi',e:'English'};
const partyStyles={d:'Dance & pop',t:'Throwbacks',r:'Hip-hop',e:'Electronic'};
const partyEnergy={peak:'Dance floor',rise:'Warm up',flow:'Mixed energy',late:'Wind down'};
const partyCrowds={small:'Small group',mid:'House party',big:'Big crowd'};
const partyById=new Map(catalog.map(t=>[t.id,t]));
function partyMatches(p,hidden=[]){
  return partyTracks.filter(([id,lang,level,styles])=>partyById.has(id)&&!hidden.includes(id)&&p.lang.includes(lang)&&
    (!p.style||[...p.style].some(s=>styles.includes(s)))&&
    (p.energy!=='peak'||level===3)&&(p.energy!=='late'||level<3));
}
function partyCode(p){
  return 'p-mood-set-'+[p.lang,p.style,p.energy,p.crowd,p.artists.join('_'),p.seed].join('.');
}
function partySettings(id){
  const m=/^p-mood-set-([hpe]{1,3})\.([dtre]{0,4})\.(peak|rise|flow|late)\.(small|mid|big)\.((?:r\d{1,3}(?:_r\d{1,3}){0,7})?)\.(\d{1,7})$/.exec(id);
  if(!m)return null;
  return {lang:m[1],style:m[2],energy:m[3],crowd:m[4],artists:m[5]?m[5].split('_'):[],seed:+m[6]};
}
function partySet(p,hidden=[]){
  const pool=partyMatches(p,hidden),ids=[],langs=[...p.lang];
  let seed=p.seed+1,lastArtist='';
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  // Pace the set without ever relaxing the language, style or energy filters.
  const aim={small:1,mid:2,big:3}[p.crowd];
  while(pool.length){
    const target=p.energy==='rise'?1:p.energy==='late'?3:p.energy==='peak'?3:aim;
    const paceWeight=p.energy==='rise'||p.energy==='late'?15:2.4;
    let best=0,score=-Infinity;
    pool.forEach(([id,lang,level,styles],i)=>{
      const t=partyById.get(id);
      const fit=random()+Number(lang===langs[ids.length%langs.length])*1.7+
        Number(p.artists.includes(t.artistId))*3-Number(t.artistId===lastArtist)*4-
        Math.abs(level-target)*paceWeight+(p.crowd==='big'&&styles.includes('d')?1:p.crowd==='small'&&styles.includes('t')?1:0);
      if(fit>score){score=fit;best=i}
    });
    const [id]=pool.splice(best,1)[0];ids.push(id);lastArtist=partyById.get(id).artistId;
  }
  const languages=langs.map(l=>partyLanguages[l]).join(' + ');
  return {id:partyCode(p),kind:'Playlist',name:partyEnergy[p.energy]+' · '+languages,description:[partyCrowds[p.crowd],...[...p.style].map(s=>partyStyles[s])].join(' · '),image:partyById.get(ids[0])?.image||'',ids};
}
