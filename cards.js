/* 동네 뒷마당 야구 — 선수 카드 610장 · 6등급 · 보관함 · 랜덤팩
 * ------------------------------------------------------------------
 * 이 파일은 게임 본편(index.html) 뒤에 붙어서 세 가지를 맡는다.
 *   1) 610장 카드 데이터(레전드·플래티넘·다이아·골드·실버·브론즈) + 시작 기본 13명
 *   2) 보관함/카드 뽑기 화면, 보유 카드만 라인업에 배치
 *   3) 배치한 카드를 실제 게임 엔진(bat/pow/spd/fld/vel/ctl/brk, 투구폼·타석)에 매핑
 * 보유 카드·팩·라인업은 localStorage('byb.cardstate.v1')에 남기고,
 * 계정 로그인 시 index.html 하단 계정 층이 player_saves(stats/lineup)로 올린다.
 */
(function () {
  'use strict';

  var doc = document;
  var W = window;

  /* ============================================================
     1. 카드 원본 데이터 — 야구게임 선수 카드 610장 스탯표(2026-12-10)
     등급 코드: L 레전드 · P 플래티넘 · D 다이아 · G 골드 · S 실버 · B 브론즈
     타자: [ID, 이름, 등급, 포지션, 타석(R/L/S), 파워, 정확, 주루]
     투수: [ID, 이름, 등급, 투구손(L/R), 투구폼(OV/TQ/SD/UN), 구속, 구위, 변화]
     · 브론즈·실버는 원본 표 그대로, 골드·다이아·플래티넘·레전드는 세 스탯에서 각각 10을 뺀 값이다
       (평균 OVR 골드 ~70 · 다이아 ~80 · 플래티넘 ~85 · 레전드 ~90).
     · BUILD 2026-12-14.2 — 아래 표 값은 그대로 두고, 카드를 만드는 단계에서
       다이아(+2)·플래티넘·레전드(+5) 카드의 모든 능력치(파워·정확·주루 / 구속·구위·변화 · 수비)를 올린다
       (지시 38·39·40 "모든 다이아 플레 레전드 능력치 2씩올려" + 42·43 "플래티넘과 레전드는 스탯 3씩 더올려").
       표를 손대지 않으므로 카드 ID·등급·이름·팩 확률은 그대로이고, CPU 전용 카드는 아래 CPU_STAT_BONUS 로 따로 +2 한다.
     ============================================================ */
  var BAT = [
    ["H121","Johnny Bench","L","C","R",93,87,65],["H122","Yogi Berra","L","C","L",87,91,59],["H124","Lou Gehrig","L","1B","L",97,97,71],
    ["H125","Albert Pujols","L","1B","R",97,97,59],["H126","Jimmie Foxx","L","1B","R",97,93,61],["H131","Rogers Hornsby","L","2B","R",91,97,69],
    ["H132","Joe Morgan","L","2B","L",79,91,93],["H133","Jackie Robinson","L","2B","R",81,93,95],["H136","Mike Schmidt","L","3B","R",97,87,79],
    ["H137","George Brett","L","3B","L",89,97,81],["H141","Honus Wagner","L","SS","R",79,97,95],["H142","Cal Ripken Jr.","L","SS","R",87,91,61],
    ["H143","Derek Jeter","L","SS","R",73,95,83],["H144","Alex Rodriguez","L","SS","R",97,93,85],["H146","Ted Williams","L","LF","L",97,97,63],
    ["H147","Barry Bonds","L","LF","L",97,97,83],["H148","Stan Musial","L","LF","L",89,97,73],["H149","Rickey Henderson","L","LF","R",75,89,97],
    ["H152","Willie Mays","L","CF","R",97,95,95],["H153","Mickey Mantle","L","CF","S",97,93,91],["H154","Ty Cobb","L","CF","L",71,97,97],
    ["H155","Joe DiMaggio","L","CF","R",93,97,75],["H156","Ken Griffey Jr.","L","CF","L",97,93,83],["H157","Babe Ruth","L","RF","L",97,97,71],
    ["H158","Hank Aaron","L","RF","R",97,97,79],["H159","Roberto Clemente","L","RF","R",81,97,87],["H160","Frank Robinson","L","RF","R",97,91,79],
    ["H161","Mel Ott","L","RF","L",95,93,67],["H162","Ichiro Suzuki","L","RF","L",57,97,97],["H165","Josh Gibson","L","C","R",97,91,73],
    ["H001","Bobby Witt Jr.","P","SS","R",94,98,98],["H002","Shohei Ohtani","P","DH","L",98,98,90],["H003","Ronald Acuña Jr.","P","RF","R",96,96,98],
    ["H011","Aaron Judge","P","RF","R",98,98,74],["H013","Juan Soto","P","RF","L",94,98,72],["H123","Mike Piazza","P","C","R",98,94,58],
    ["H127","Frank Thomas","P","1B","R",98,98,58],["H128","Miguel Cabrera","P","1B","R",96,98,58],["H129","Willie McCovey","P","1B","L",98,88,58],
    ["H130","Harmon Killebrew","P","1B","R",98,80,58],["H134","Rod Carew","P","2B","L",62,98,88],["H135","Roberto Alomar","P","2B","S",80,96,92],
    ["H138","Chipper Jones","P","3B","S",94,98,72],["H139","Eddie Mathews","P","3B","L",98,90,68],["H140","Wade Boggs","P","3B","L",68,98,64],
    ["H145","Ernie Banks","P","SS","R",96,88,72],["H150","Joe Jackson","P","LF","L",74,98,86],["H151","Pete Rose","P","LF","S",62,98,84],
    ["H163","Tony Gwynn","P","RF","L",58,98,74],["H164","Al Kaline","P","RF","R",86,94,74],["H166","Roy Campanella","P","C","R",86,88,60],
    ["H167","Carlton Fisk","P","C","R",88,84,66],["H168","Gary Carter","P","C","R",86,84,62],["H169","Iván Rodríguez","P","C","R",80,90,70],
    ["H170","Johnny Mize","P","1B","L",94,94,58],["H171","Hank Greenberg","P","1B","R",96,90,60],["H172","Eddie Murray","P","1B","S",90,90,58],
    ["H173","Jeff Bagwell","P","1B","R",88,92,76],["H174","Charlie Gehringer","P","2B","L",70,96,74],["H175","Ryne Sandberg","P","2B","R",80,90,84],
    ["H176","Nap Lajoie","P","2B","R",82,96,74],["H177","Brooks Robinson","P","3B","R",66,86,60],["H178","Paul Molitor","P","3B","R",70,94,88],
    ["H179","Ozzie Smith","P","SS","S",58,84,94],["H180","Barry Larkin","P","SS","R",72,92,92],["H181","Robin Yount","P","SS","R",76,92,80],
    ["H182","Pee Wee Reese","P","SS","R",60,84,78],["H183","Carl Yastrzemski","P","LF","L",84,92,70],["H184","Willie Stargell","P","LF","L",96,86,58],
    ["H185","Lou Brock","P","LF","L",62,88,98],["H186","Tris Speaker","P","CF","L",74,98,80],["H187","Duke Snider","P","CF","L",92,90,72],
    ["H188","Kirby Puckett","P","CF","R",78,94,74],["H189","Andruw Jones","P","CF","R",90,80,82],["H190","Reggie Jackson","P","RF","L",98,82,74],
    ["H191","Dave Winfield","P","RF","R",90,88,80],["H192","Vladimir Guerrero Sr.","P","RF","R",88,96,74],["H193","Sammy Sosa","P","RF","R",98,80,76],
    ["H194","Edgar Martínez","P","DH","R",86,98,58],["H004","José Ramírez","D","3B","S",86,90,84],["H005","Elly De La Cruz","D","SS","S",86,80,92],
    ["H006","Kyle Tucker","D","LF","L",88,90,80],["H007","Julio Rodríguez","D","CF","R",84,86,88],["H008","Fernando Tatis Jr.","D","RF","R",88,84,86],
    ["H009","Gunnar Henderson","D","3B","L",88,86,80],["H010","Mookie Betts","D","2B","R",84,90,80],["H012","Francisco Lindor","D","SS","S",84,86,82],
    ["H014","Yordan Alvarez","D","DH","L",92,92,54],["H015","Freddie Freeman","D","1B","L",84,92,60],["H016","Corey Seager","D","SS","L",90,88,60],
    ["H017","Vladimir Guerrero Jr.","D","1B","R",88,90,54],["H018","Cal Raleigh","D","C","S",92,82,52],["H195","Buster Posey","D","C","R",68,86,54],
    ["H196","Joe Mauer","D","C","L",56,90,56],["H197","Thurman Munson","D","C","R",64,84,56],["H198","Bill Dickey","D","C","L",70,84,52],
    ["H199","Todd Helton","D","1B","L",78,90,54],["H200","Keith Hernandez","D","1B","L",62,88,58],["H201","Don Mattingly","D","1B","L",74,90,52],
    ["H202","Jim Thome","D","1B","L",92,78,52],["H203","Craig Biggio","D","2B","R",68,86,80],["H204","Robinson Canó","D","2B","L",78,88,56],
    ["H205","Chase Utley","D","2B","L",78,86,78],["H206","Bobby Doerr","D","2B","R",66,82,56],["H207","Adrián Beltré","D","3B","R",82,86,60],
    ["H208","Scott Rolen","D","3B","R",78,84,70],["H209","Nolan Arenado","D","3B","R",82,84,58],["H210","Graig Nettles","D","3B","L",76,72,52],
    ["H211","Nomar Garciaparra","D","SS","R",68,92,70],["H212","Alan Trammell","D","SS","R",62,84,74],["H213","Miguel Tejada","D","SS","R",80,82,60],
    ["H214","Troy Tulowitzki","D","SS","R",78,84,60],["H215","Manny Ramírez","D","LF","R",90,92,54],["H216","Jim Rice","D","LF","R",88,82,56],
    ["H217","Albert Belle","D","LF","R",90,82,56],["H218","Ryan Braun","D","LF","R",82,86,78],["H219","Carlos Beltrán","D","CF","S",78,86,82],
    ["H220","Andrew McCutchen","D","CF","R",74,84,78],["H221","Dale Murphy","D","CF","R",82,78,70],["H222","Jim Edmonds","D","CF","L",80,78,70],
    ["H223","Larry Walker","D","RF","L",84,90,78],["H224","Gary Sheffield","D","RF","R",86,84,64],["H225","Dwight Evans","D","RF","R",78,80,60],
    ["H226","Juan González","D","RF","R",88,78,54],["H227","David Ortiz","D","DH","L",92,86,52],["H228","Harold Baines","D","DH","L",68,78,52],
    ["H229","Ted Simmons","G","C","S",69,75,49],["H230","Joe Torre","G","C","R",65,77,49],["H231","Lance Parrish","G","C","R",71,65,49],
    ["H232","Jorge Posada","G","C","S",71,75,49],["H233","Mickey Cochrane","G","C","L",61,81,61],["H234","Gabby Hartnett","G","C","R",71,77,49],
    ["H235","Mark McGwire","G","1B","R",89,67,49],["H236","Rafael Palmeiro","G","1B","L",81,77,49],["H237","Fred McGriff","G","1B","L",79,77,49],
    ["H238","Joey Votto","G","1B","L",71,87,53],["H239","Orlando Cepeda","G","1B","R",77,77,53],["H240","Mark Teixeira","G","1B","S",77,75,51],
    ["H241","Prince Fielder","G","1B","L",81,71,49],["H242","Frankie Frisch","G","2B","S",55,79,75],["H243","Lou Whitaker","G","2B","L",65,77,61],
    ["H244","Bobby Grich","G","2B","R",69,73,59],["H245","Jeff Kent","G","2B","R",75,75,53],["H246","Dustin Pedroia","G","2B","R",55,79,61],
    ["H247","Ian Kinsler","G","2B","R",69,71,71],["H248","Brandon Phillips","G","2B","R",61,71,69],["H249","Ron Santo","G","3B","R",75,77,53],
    ["H250","Home Run Baker","G","3B","L",63,75,67],["H251","Pie Traynor","G","3B","R",53,81,63],["H252","Dick Allen","G","3B","R",81,75,63],
    ["H253","Matt Williams","G","3B","R",79,69,53],["H254","Evan Longoria","G","3B","R",73,71,59],["H255","Josh Donaldson","G","3B","R",79,75,55],
    ["H256","Luke Appling","G","SS","R",49,83,61],["H257","Joe Cronin","G","SS","R",63,81,55],["H258","Arky Vaughan","G","SS","L",55,83,65],
    ["H259","Jimmy Rollins","G","SS","S",63,71,81],["H260","Hanley Ramírez","G","SS","R",73,79,75],["H261","Omar Vizquel","G","SS","S",49,69,71],
    ["H262","Dave Concepción","G","SS","R",57,69,65],["H263","Ralph Kiner","G","LF","R",85,71,51],["H264","Billy Williams","G","LF","L",75,81,59],
    ["H265","Zack Wheat","G","LF","L",59,81,61],["H266","Goose Goslin","G","LF","L",71,79,57],["H267","Jose Canseco","G","LF","R",85,65,71],
    ["H268","Matt Holliday","G","LF","R",75,81,57],["H269","Luis Gonzalez","G","LF","L",71,75,53],["H270","Richie Ashburn","G","CF","L",49,81,75],
    ["H271","Larry Doby","G","CF","L",75,75,67],["H272","Bernie Williams","G","CF","S",67,77,61],["H273","Kenny Lofton","G","CF","L",51,75,87],
    ["H274","Torii Hunter","G","CF","R",69,69,67],["H275","Fred Lynn","G","CF","L",71,73,61],["H276","Vada Pinson","G","CF","L",65,75,79],
    ["H277","Paul Waner","G","RF","L",53,85,65],["H278","Sam Crawford","G","RF","L",65,77,73],["H279","Harry Heilmann","G","RF","R",61,87,53],
    ["H280","Andre Dawson","G","RF","R",75,71,71],["H281","Dave Parker","G","RF","L",77,75,65],["H282","Bobby Abreu","G","RF","L",67,79,73],
    ["H283","Shawn Green","G","RF","L",75,75,65],["H284","Nelson Cruz","G","DH","R",81,71,49],["H285","Hal McRae","G","DH","R",61,77,57],
    ["H286","Chili Davis","G","DH","S",65,73,51],["H287","Travis Hafner","G","DH","L",75,75,49],["H288","Frank Howard","G","DH","R",85,65,49],
    ["H019","Corbin Carroll","S","CF","L",62,66,74],["H020","Trea Turner","S","SS","R",56,68,74],["H021","Byron Buxton","S","CF","R",70,56,72],
    ["H022","Mike Trout","S","RF","R",72,68,56],["H023","Jazz Chisholm Jr.","S","2B","L",66,56,72],["H024","Oneil Cruz","S","SS","L",70,52,72],
    ["H025","Bryce Harper","S","1B","L",70,68,54],["H026","Ketel Marte","S","2B","S",66,70,56],["H027","Michael Harris II","S","CF","L",62,62,68],
    ["H028","Jackson Chourio","S","CF","R",64,60,66],["H029","Jose Altuve","S","2B","R",56,68,60],["H030","Manny Machado","S","3B","R",70,64,50],
    ["H031","Cody Bellinger","S","CF","L",62,62,60],["H032","Marcus Semien","S","2B","R",60,60,58],["H033","Riley Greene","S","LF","L",66,60,52],
    ["H034","Adolis García","S","RF","R",70,52,56],["H035","Wyatt Langford","S","RF","R",60,56,60],["H036","Rafael Devers","S","DH","L",70,64,42],
    ["H037","J.T. Realmuto","S","C","R",58,62,54],["H038","Alex Bregman","S","3B","R",60,66,48],["H039","Austin Riley","S","3B","R",70,60,44],
    ["H040","Junior Caminero","S","3B","R",68,56,50],["H041","Seiya Suzuki","S","LF","R",64,58,52],["H042","William Contreras","S","C","R",62,66,44],
    ["H043","Pete Alonso","S","1B","R",70,60,42],["H044","Matt Olson","S","1B","L",68,62,42],["H045","Matt Chapman","S","3B","R",64,54,54],
    ["H046","Brandon Nimmo","S","LF","L",56,64,52],["H047","Bryan Reynolds","S","RF","S",58,62,52],["H048","Gleyber Torres","S","2B","R",58,62,50],
    ["H049","Willy Adames","S","SS","R",64,54,52],["H050","Steven Kwan","S","LF","L",40,70,60],["H051","Dansby Swanson","S","SS","R",56,56,56],
    ["H052","Ian Happ","S","LF","S",60,60,48],["H053","Kyle Schwarber","S","DH","L",72,56,40],["H054","Marcell Ozuna","S","DH","R",66,62,40],
    ["H055","Brent Rooker","S","DH","R",68,56,44],["H056","Adley Rutschman","S","C","S",56,68,42],["H057","Paul Goldschmidt","S","1B","R",56,64,46],
    ["H058","Carlos Correa","S","SS","R",58,64,44],["H059","Salvador Perez","S","C","R",68,56,40],["H060","Giancarlo Stanton","S","DH","R",70,54,40],
    ["H289","Brian McCann","S","C","L",62,62,40],["H290","Russell Martin","S","C","R",52,58,46],["H291","Carlos Delgado","S","1B","L",68,64,40],
    ["H292","Adrián González","S","1B","L",62,66,40],["H293","Placido Polanco","S","2B","R",40,66,52],["H294","José Vidro","S","2B","S",44,66,42],
    ["H295","Aramis Ramírez","S","3B","R",66,62,40],["H296","Michael Young","S","3B","R",52,68,48],["H297","Edgar Rentería","S","SS","R",52,64,62],
    ["H298","Rafael Furcal","S","SS","S",44,60,70],["H299","Carl Crawford","S","LF","L",48,62,74],["H300","Raúl Ibañez","S","LF","L",62,62,40],
    ["H301","Johnny Damon","S","CF","L",52,62,64],["H302","Shane Victorino","S","CF","S",48,58,66],["H303","Magglio Ordóñez","S","RF","R",62,68,44],
    ["H304","Jayson Werth","S","RF","R",64,58,56],["H305","Victor Martínez","S","DH","S",54,68,40],["H306","Billy Butler","S","DH","R",52,62,40],
    ["H061","Jarren Duran","B","LF","L",56,58,66],["H062","Luis Robert Jr.","B","CF","R",64,52,64],["H063","Randy Arozarena","B","LF","R",60,54,62],
    ["H064","CJ Abrams","B","SS","L",52,56,66],["H065","Ozzie Albies","B","2B","S",58,54,60],["H066","Zach Neto","B","SS","R",58,54,60],
    ["H067","Pete Crow-Armstrong","B","CF","L",58,48,66],["H068","Brice Turang","B","2B","L",44,58,66],["H069","Royce Lewis","B","3B","R",58,54,56],
    ["H070","Nico Hoerner","B","2B","R",42,62,62],["H071","Andrés Giménez","B","2B","L",48,56,62],["H072","Bo Bichette","B","SS","R",52,64,50],
    ["H073","Daulton Varsho","B","CF","L",58,46,62],["H074","Cedric Mullins","B","CF","L",52,50,64],["H075","Brenton Doyle","B","CF","R",54,46,66],
    ["H076","Josh Naylor","B","1B","L",56,60,48],["H077","Anthony Volpe","B","SS","R",52,50,62],["H078","Teoscar Hernández","B","LF","R",62,52,50],
    ["H079","Ceddanne Rafaela","B","CF","R",48,50,66],["H080","Will Smith","B","C","R",58,62,42],["H081","Maikel Garcia","B","3B","R",42,58,62],
    ["H082","Noelvi Marte","B","3B","R",52,54,56],["H083","Jeremy Peña","B","SS","R",50,56,56],["H084","Christian Yelich","B","LF","L",52,58,52],
    ["H085","Michael Busch","B","1B","L",58,56,46],["H086","Harrison Bader","B","CF","R",50,50,60],["H087","Lars Nootbaar","B","RF","L",52,54,54],
    ["H088","Luis Arraez","B","2B","L",42,66,50],["H089","Ezequiel Tovar","B","SS","R",52,50,56],["H090","Jung Hoo Lee","B","CF","L",40,64,54],
    ["H091","Nick Castellanos","B","RF","R",56,56,46],["H092","Christian Walker","B","1B","R",60,54,42],["H093","Jake Cronenworth","B","2B","L",52,54,50],
    ["H094","Masyn Winn","B","SS","R",44,52,60],["H095","Lourdes Gurriel Jr.","B","LF","R",58,54,44],["H096","Shea Langeliers","B","C","R",60,52,42],
    ["H097","Willson Contreras","B","C","R",56,58,40],["H098","Austin Wells","B","C","L",58,54,42],["H099","Vinnie Pasquantino","B","1B","L",54,60,40],
    ["H100","Jeff McNeil","B","2B","L",42,60,52],["H101","Ryan McMahon","B","3B","L",56,50,48],["H102","Josh Jung","B","3B","R",58,52,44],
    ["H103","Anthony Santander","B","RF","S",62,50,42],["H104","Jesús Sánchez","B","RF","L",58,48,48],["H105","Sean Murphy","B","C","R",58,54,40],
    ["H106","Spencer Torkelson","B","1B","R",60,50,42],["H107","Brendan Donovan","B","2B","L",44,60,48],["H108","Michael Conforto","B","LF","L",56,52,44],
    ["H109","Joc Pederson","B","DH","L",58,52,42],["H110","Jorge Soler","B","DH","R",60,52,40],["H111","Logan O'Hoppe","B","C","R",58,52,40],
    ["H112","Triston Casas","B","1B","L",58,52,40],["H113","Isaac Paredes","B","3B","R",58,52,40],["H114","Eugenio Suárez","B","3B","R",60,48,42],
    ["H115","Mike Yastrzemski","B","RF","L",54,50,46],["H116","Mickey Moniak","B","RF","L",50,48,52],["H117","Alejandro Kirk","B","C","R",48,60,40],
    ["H118","Rhys Hoskins","B","1B","R",58,50,40],["H119","Nathaniel Lowe","B","1B","L",48,58,40],["H120","Justin Turner","B","DH","R",48,58,40],
    ["H307","Mike Matheny","B","C","R",40,48,40],["H308","Benito Santiago","B","C","R",52,52,44],["H309","Javy López","B","C","R",58,54,40],
    ["H310","Jason Varitek","B","C","S",54,52,40],["H311","Ramón Hernández","B","C","R",48,52,40],["H312","A.J. Pierzynski","B","C","L",48,54,40],
    ["H313","Lyle Overbay","B","1B","L",44,54,40],["H314","Derrek Lee","B","1B","R",58,56,46],["H315","Carlos Peña","B","1B","L",62,48,42],
    ["H316","Adam LaRoche","B","1B","L",56,52,40],["H317","Paul Konerko","B","1B","R",62,56,40],["H318","Mark Grace","B","1B","L",40,62,40],
    ["H319","John Olerud","B","1B","L",44,62,40],["H320","Mark Loretta","B","2B","R",40,58,42],["H321","Jay Bell","B","2B","R",46,52,48],
    ["H322","Chuck Knoblauch","B","2B","R",40,56,62],["H323","Julio Franco","B","2B","R",42,58,52],["H324","Damion Easley","B","2B","R",50,50,52],
    ["H325","Mickey Morandini","B","2B","L",40,52,54],["H326","Bret Boone","B","2B","R",54,50,42],["H327","Robin Ventura","B","3B","L",52,54,40],
    ["H328","Terry Pendleton","B","3B","S",44,58,48],["H329","Ken Caminiti","B","3B","S",56,52,44],["H330","Mike Lowell","B","3B","R",52,58,40],
    ["H331","Aaron Boone","B","3B","R",50,50,52],["H332","Kevin Youkilis","B","3B","R",54,60,42],["H333","Casey Blake","B","3B","R",52,50,44],
    ["H334","Tony Fernández","B","SS","S",40,60,54],["H335","Walt Weiss","B","SS","S",40,48,46],["H336","Orlando Cabrera","B","SS","R",42,54,56],
    ["H337","Marco Scutaro","B","SS","R",40,58,46],["H338","Julio Lugo","B","SS","R",42,50,62],["H339","Jhonny Peralta","B","SS","R",52,54,40],
    ["H340","Stephen Drew","B","SS","L",52,50,50],["H341","Brady Anderson","B","LF","L",52,50,62],["H342","Garret Anderson","B","LF","L",56,58,42],
    ["H343","Pat Burrell","B","LF","R",60,50,40],["H344","Ryan Klesko","B","LF","L",58,52,42],["H345","Moisés Alou","B","LF","R",52,62,42],
    ["H346","Rusty Greer","B","LF","L",44,56,44],["H347","Steve Finley","B","CF","L",54,52,62],["H348","Mike Cameron","B","CF","R",56,46,58],
    ["H349","Devon White","B","CF","S",48,50,64],["H350","Marquis Grissom","B","CF","R",48,52,62],["H351","Lenny Dykstra","B","CF","L",42,56,62],
    ["H352","Coco Crisp","B","CF","S",44,50,62],["H353","Rick Monday","B","CF","L",54,50,52],["H354","Raúl Mondesi","B","RF","R",58,50,62],
    ["H355","Reggie Sanders","B","RF","R",56,46,60],["H356","Brian Giles","B","RF","L",54,62,46],["H357","Jermaine Dye","B","RF","R",58,54,44],
    ["H358","Bobby Higginson","B","RF","L",50,56,40],["H359","Trot Nixon","B","RF","L",52,54,40],["H360","José Guillén","B","RF","R",54,52,40],
    ["H361","Matt Stairs","B","DH","L",56,48,40],["H362","Greg Luzinski","B","DH","R",62,52,40],["H363","Cliff Johnson","B","DH","R",52,46,40],
    ["H364","Kendrys Morales","B","DH","S",54,56,40],["H365","Mike Sweeney","B","DH","R",52,60,40],["H366","Ellis Burks","B","DH","R",58,54,50]
  ];
  var PIT = [
    ["P081","Walter Johnson","L","R","SD",97,97,77],["P082","Cy Young","L","R","OV",87,93,85],["P083","Christy Mathewson","L","R","OV",85,93,97],
    ["P084","Lefty Grove","L","L","OV",97,97,83],["P085","Sandy Koufax","L","L","OV",97,97,97],["P086","Bob Gibson","L","R","TQ",95,97,91],
    ["P087","Nolan Ryan","L","R","OV",97,97,89],["P088","Tom Seaver","L","R","OV",93,95,91],["P089","Randy Johnson","L","L","TQ",97,97,95],
    ["P090","Pedro Martínez","L","R","TQ",93,97,97],["P091","Greg Maddux","L","R","TQ",73,97,97],["P092","Roger Clemens","L","R","OV",97,97,93],
    ["P093","Clayton Kershaw","L","L","TQ",91,97,97],["P094","Mariano Rivera","L","R","TQ",89,97,89],["P095","Steve Carlton","L","L","OV",91,95,97],
    ["P096","Warren Spahn","L","L","TQ",79,93,93],["P097","Juan Marichal","L","R","TQ",85,95,95],["P098","Bob Feller","L","R","OV",97,95,87],
    ["P099","Satchel Paige","L","R","TQ",93,95,93],["P102","John Smoltz","L","R","OV",91,95,95],["P001","Tarik Skubal","P","L","TQ",96,98,96],
    ["P003","Paul Skenes","P","R","OV",98,98,92],["P004","Jacob deGrom","P","R","OV",98,98,92],["P100","Whitey Ford","P","L","TQ",80,92,94],
    ["P101","Jim Palmer","P","R","OV",88,94,90],["P103","Tom Glavine","P","L","TQ",72,90,94],["P104","Roy Halladay","P","R","OV",88,98,92],
    ["P105","Dennis Eckersley","P","R","SD",88,94,92],["P106","Trevor Hoffman","P","R","OV",84,90,94],["P107","Pete Alexander","P","R","OV",86,94,92],
    ["P108","Carl Hubbell","P","L","TQ",70,90,98],["P109","Don Drysdale","P","R","SD",92,90,84],["P110","Phil Niekro","P","R","OV",58,88,98],
    ["P111","Gaylord Perry","P","R","OV",80,88,90],["P112","Don Sutton","P","R","OV",80,88,90],["P113","Fergie Jenkins","P","R","OV",84,90,88],
    ["P114","Bert Blyleven","P","R","OV",86,92,98],["P115","Rollie Fingers","P","R","OV",80,86,90],["P116","Goose Gossage","P","R","OV",98,90,78],
    ["P117","Bruce Sutter","P","R","OV",80,88,98],["P118","Hoyt Wilhelm","P","R","OV",58,84,98],["P119","Robin Roberts","P","R","OV",88,90,86],
    ["P120","Early Wynn","P","R","OV",86,88,84],["P121","Hal Newhouser","P","L","OV",88,90,86],["P122","Jim Bunning","P","R","SD",88,88,86],
    ["P123","Red Ruffing","P","R","OV",88,88,84],["P124","Lefty Gomez","P","L","OV",88,86,84],["P125","Dazzy Vance","P","R","OV",96,90,84],
    ["P126","Eddie Plank","P","L","SD",74,84,94],["P127","Rube Waddell","P","L","OV",94,90,88],["P128","Mordecai Brown","P","R","OV",74,86,94],
    ["P002","Edwin Díaz","D","R","TQ",88,92,90],["P005","Garrett Crochet","D","L","TQ",92,90,82],["P006","Zack Wheeler","D","R","OV",86,92,88],
    ["P007","Chris Sale","D","L","SD",80,92,92],["P008","Yoshinobu Yamamoto","D","R","OV",82,88,92],["P009","Spencer Strider","D","R","OV",92,90,80],
    ["P010","Corbin Burnes","D","R","TQ",86,88,90],["P011","Gerrit Cole","D","R","OV",88,88,84],["P012","Logan Webb","D","R","TQ",76,88,92],
    ["P129","Mike Mussina","D","R","OV",74,84,88],["P130","Curt Schilling","D","R","OV",86,86,90],["P131","Félix Hernández","D","R","OV",86,86,90],
    ["P132","CC Sabathia","D","L","TQ",84,84,82],["P133","Roy Oswalt","D","R","OV",84,84,84],["P134","Johan Santana","D","L","OV",82,86,92],
    ["P135","Orel Hershiser","D","R","TQ",72,82,88],["P136","Dwight Gooden","D","R","OV",90,86,88],["P137","Jack Morris","D","R","OV",80,80,88],
    ["P138","Andy Pettitte","D","L","TQ",74,82,84],["P139","Kevin Brown","D","R","TQ",84,86,86],["P140","David Cone","D","R","SD",82,84,90],
    ["P141","Tim Lincecum","D","R","OV",82,84,92],["P142","Zack Greinke","D","R","TQ",76,84,90],["P143","Jon Lester","D","L","TQ",80,82,84],
    ["P144","Madison Bumgarner","D","L","TQ",82,84,84],["P145","Chris Carpenter","D","R","OV",82,84,84],["P146","Mark Buehrle","D","L","TQ",60,76,84],
    ["P147","Billy Wagner","D","L","OV",92,86,82],["P148","Lee Smith","D","R","OV",88,82,78],["P149","Joe Nathan","D","R","OV",86,84,88],
    ["P150","Francisco Rodríguez","D","R","OV",86,84,92],["P151","Jonathan Papelbon","D","R","OV",86,84,80],["P152","Craig Kimbrel","D","R","OV",90,88,84],
    ["P153","Tommy John","G","L","TQ",53,71,79],["P154","Jim Kaat","G","L","TQ",61,73,75],["P155","Jerry Koosman","G","L","OV",71,75,77],
    ["P156","Luis Tiant","G","R","TQ",69,75,79],["P157","Dave Stieb","G","R","OV",71,77,83],["P158","Dennis Martínez","G","R","TQ",63,73,79],
    ["P159","Bret Saberhagen","G","R","OV",71,77,79],["P160","Frank Viola","G","L","OV",61,73,81],["P161","Dave Stewart","G","R","OV",71,75,81],
    ["P162","Jimmy Key","G","L","TQ",57,71,77],["P163","Vida Blue","G","L","OV",81,77,69],["P164","Ron Guidry","G","L","OV",77,77,81],
    ["P165","Bob Lemon","G","R","OV",71,77,77],["P166","Red Faber","G","R","OV",65,73,75],["P167","Burleigh Grimes","G","R","OV",65,73,77],
    ["P168","Waite Hoyt","G","R","OV",67,73,75],["P169","Stan Coveleski","G","R","OV",63,71,81],["P170","Eppa Rixey","G","L","OV",63,71,73],
    ["P171","Ted Lyons","G","R","OV",63,73,75],["P172","Rick Reuschel","G","R","OV",65,73,75],["P173","Cole Hamels","G","L","TQ",71,77,81],
    ["P174","Cliff Lee","G","L","OV",67,79,81],["P175","Josh Beckett","G","R","OV",81,79,79],["P176","Corey Kluber","G","R","TQ",71,79,85],
    ["P177","Dallas Keuchel","G","L","TQ",55,73,79],["P178","Johnny Cueto","G","R","OV",69,77,81],["P179","Adam Wainwright","G","R","OV",65,77,85],
    ["P180","Jake Peavy","G","R","OV",75,77,81],["P181","Jered Weaver","G","R","TQ",61,75,79],["P182","David Price","G","L","OV",77,79,79],
    ["P183","John Franco","G","L","TQ",57,71,77],["P184","Jeff Reardon","G","R","OV",71,73,73],["P185","Dan Quisenberry","G","R","UN",49,71,79],
    ["P186","Kent Tekulve","G","R","UN",51,71,79],["P187","Tug McGraw","G","L","OV",69,71,79],["P188","Sparky Lyle","G","L","OV",71,73,79],
    ["P189","Dave Righetti","G","L","OV",77,73,75],["P190","Kenley Jansen","G","R","TQ",79,79,71],["P191","Aroldis Chapman","G","L","OV",89,79,69],
    ["P192","Brad Lidge","G","R","OV",77,77,87],["P013","Roki Sasaki","S","R","OV",74,64,68],["P014","Mason Miller","S","R","OV",74,68,62],
    ["P015","Dylan Cease","S","R","OV",70,64,68],["P016","Kodai Senga","S","R","OV",66,64,72],["P017","Blake Snell","S","L","TQ",64,68,68],
    ["P018","Tyler Glasnow","S","R","TQ",70,64,66],["P019","Cole Ragans","S","L","TQ",68,64,66],["P020","Jhoan Duran","S","R","OV",74,62,62],
    ["P021","Andrés Muñoz","S","R","TQ",70,62,66],["P022","Hunter Greene","S","R","OV",74,64,58],["P023","Ryan Helsley","S","R","OV",74,62,60],
    ["P024","Max Fried","S","L","TQ",60,66,68],["P025","George Kirby","S","R","OV",66,66,62],["P026","Hunter Brown","S","R","OV",66,62,66],
    ["P027","Framber Valdez","S","L","TQ",58,64,70],["P028","Aaron Nola","S","R","TQ",60,62,70],["P029","Freddy Peralta","S","R","TQ",66,62,64],
    ["P030","Bryan Woo","S","R","OV",66,62,62],["P031","Zac Gallen","S","R","OV",62,62,66],["P032","Josh Hader","S","L","TQ",66,62,62],
    ["P033","Devin Williams","S","R","TQ",58,60,70],["P034","Nathan Eovaldi","S","R","OV",64,62,62],["P035","Jesús Luzardo","S","L","TQ",66,60,62],
    ["P036","MacKenzie Gore","S","L","TQ",66,60,60],["P037","Sonny Gray","S","R","TQ",56,60,66],["P038","Joe Ryan","S","R","TQ",60,60,60],
    ["P039","Shota Imanaga","S","L","TQ",54,60,64],["P040","Tyler Rogers","S","R","UN",44,56,70],["P193","Tim Hudson","S","R","TQ",54,62,70],
    ["P194","Derek Lowe","S","R","TQ",50,60,68],["P195","Mike Hampton","S","L","TQ",52,60,68],["P196","Brandon Webb","S","R","TQ",56,62,72],
    ["P197","Carlos Zambrano","S","R","OV",66,62,66],["P198","Ben Sheets","S","R","OV",66,64,70],["P199","Mark Prior","S","R","OV",68,64,68],
    ["P200","Kerry Wood","S","R","OV",72,66,66],["P201","Jeff Samardzija","S","R","OV",66,58,62],["P202","Gio González","S","L","OV",60,60,70],
    ["P203","José Fernández","S","R","OV",72,70,70],["P204","Francisco Liriano","S","L","SD",64,62,72],["P041","Sandy Alcantara","B","R","OV",66,62,60],
    ["P042","Shane McClanahan","B","L","TQ",64,62,60],["P043","Pablo López","B","R","OV",60,60,62],["P044","Luis Castillo","B","R","TQ",62,60,60],
    ["P045","Kevin Gausman","B","R","OV",56,58,66],["P046","Michael King","B","R","OV",58,58,62],["P047","Max Scherzer","B","R","OV",56,58,60],
    ["P048","Yu Darvish","B","R","OV",54,58,62],["P049","Jared Jones","B","R","OV",64,56,54],["P050","Jack Flaherty","B","R","OV",56,56,60],
    ["P051","Gavin Williams","B","R","OV",60,56,56],["P052","Grayson Rodriguez","B","R","OV",60,56,56],["P053","Justin Verlander","B","R","OV",54,58,58],
    ["P054","Cristopher Sánchez","B","L","TQ",52,56,62],["P055","Tanner Bibee","B","R","OV",54,56,58],["P056","Brandon Woodruff","B","R","OV",56,56,56],
    ["P057","Reid Detmers","B","L","TQ",52,54,60],["P058","Mitch Keller","B","R","OV",56,54,56],["P059","Raisel Iglesias","B","R","TQ",56,54,56],
    ["P060","Seth Lugo","B","R","OV",50,54,60],["P061","Brayan Bello","B","R","TQ",56,52,56],["P062","Spencer Schwellenbach","B","R","OV",56,54,54],
    ["P063","Taj Bradley","B","R","TQ",58,54,52],["P064","Bailey Ober","B","R","OV",52,54,56],["P065","Ranger Suárez","B","L","TQ",46,56,60],
    ["P066","Kris Bubic","B","L","OV",52,54,56],["P067","Clarke Schmidt","B","R","TQ",54,52,56],["P068","Jonathan Loáisiga","B","R","SD",56,52,54],
    ["P069","Joe Kelly","B","R","SD",56,52,54],["P070","Lucas Giolito","B","R","OV",52,52,54],["P071","Merrill Kelly","B","R","TQ",46,52,58],
    ["P072","Jordan Montgomery","B","L","TQ",46,52,56],["P073","Adam Ottavino","B","R","SD",46,50,56],["P074","Scott Alexander","B","L","SD",44,48,56],
    ["P075","Kyle Hendricks","B","R","TQ",40,48,58],["P076","Danny Coulombe","B","L","SD",44,48,54],["P077","Ryan Thompson","B","R","UN",42,46,58],
    ["P078","Hoby Milner","B","L","UN",42,46,56],["P079","Tim Hill","B","L","UN",40,44,58],["P080","Brent Suter","B","L","SD",42,46,52],
    ["P205","Kevin Millwood","B","R","OV",54,52,56],["P206","Jamie Moyer","B","L","TQ",40,46,62],["P207","Bartolo Colón","B","R","OV",56,54,58],
    ["P208","Kenny Rogers","B","L","TQ",46,50,56],["P209","Pat Hentgen","B","R","OV",52,50,54],["P210","Chuck Finley","B","L","OV",54,54,60],
    ["P211","Jason Schmidt","B","R","OV",62,56,56],["P212","Brad Radke","B","R","OV",44,52,60],["P213","Kevin Appier","B","R","OV",54,54,62],
    ["P214","Scott Erickson","B","R","TQ",48,48,52],["P215","Jeff Suppan","B","R","TQ",42,46,52],["P216","Livan Hernández","B","R","OV",46,50,54],
    ["P217","Orlando Hernández","B","R","TQ",52,54,60],["P218","Matt Morris","B","R","OV",52,52,58],["P219","Esteban Loaiza","B","R","OV",52,48,52],
    ["P220","Tim Wakefield","B","R","OV",40,44,62],["P221","R.A. Dickey","B","R","OV",40,48,62],["P222","Charlie Hough","B","R","OV",40,44,62],
    ["P223","Tom Candiotti","B","R","OV",40,44,62],["P224","Danny Jackson","B","L","OV",52,52,56],["P225","Troy Percival","B","R","OV",62,56,54],
    ["P226","Robb Nen","B","R","OV",64,58,60],["P227","John Wetteland","B","R","OV",58,54,56],["P228","Jeff Montgomery","B","R","OV",52,52,56],
    ["P229","Todd Jones","B","R","OV",54,50,52],["P230","Francisco Cordero","B","R","OV",62,52,54],["P231","Brian Wilson","B","R","OV",64,56,60],
    ["P232","José Valverde","B","R","OV",64,54,58],["P233","Jason Isringhausen","B","R","OV",58,52,58],["P234","Tom Henke","B","R","OV",60,56,54],
    ["P235","Rod Beck","B","R","OV",54,52,50],["P236","Rick Aguilera","B","R","OV",56,56,58],["P237","Chad Bradford","B","R","UN",40,44,58],
    ["P238","Gene Garber","B","R","UN",40,44,56],["P239","Ted Abernathy","B","R","UN",40,46,58],["P240","Brad Ziegler","B","R","UN",40,44,58],
    ["P241","Mike Myers","B","L","SD",40,42,54],["P242","Darren O'Day","B","R","SD",52,50,56],["P243","Joe Smith","B","R","SD",46,48,56],
    ["P244","Steve Cishek","B","R","SD",52,48,56]
  ];

  /* 시작 기본 13명 — 브론즈(40~50대). 앞 9명이 타자, 뒤 4명이 투구폼 4종 투수 */
  var BASE_BAT = [
    ['B001', '뭉치', 'CF', 'R', 46, 52, 58, { ht: 1.00, build: 'slim', hairStyle: 'spike', capBack: true, hair: '#2b1b12', skin: '#f0c39a' }],
    ['B002', '탄탄', '2B', 'R', 44, 56, 50, { ht: 0.93, build: 'slim', hairStyle: 'bowl', glasses: true, hair: '#151210', skin: '#c98a58' }],
    ['B003', '빅보', '1B', 'R', 58, 44, 40, { ht: 1.14, build: 'big', hairStyle: 'buzz', hair: '#6b3f1c', skin: '#f6d0a6' }],
    ['B004', '깜찍', 'SS', 'L', 42, 54, 52, { ht: 0.96, build: 'slim', hairStyle: 'pony', hair: '#241a12', skin: '#c98a58' }],
    ['B005', '뚱이', 'C', 'R', 52, 46, 42, { ht: 1.06, build: 'big', hairStyle: 'curly', hair: '#33231a', skin: '#f0c39a' }],
    ['B006', '철봉', '3B', 'L', 48, 50, 46, { ht: 1.09, build: 'mid', hairStyle: 'flat', hair: '#151210', skin: '#a86a3f' }],
    ['B007', '콩콩', 'LF', 'R', 40, 48, 60, { ht: 0.89, build: 'slim', hairStyle: 'spike', hair: '#5a3a1e', skin: '#f6d0a6' }],
    ['B008', '순돌', 'RF', 'R', 44, 52, 48, { ht: 1.01, build: 'mid', hairStyle: 'bowl', capBack: true, hair: '#c8a06a', skin: '#f0c39a' }],
    ['B009', '참새', 'SS', 'R', 46, 50, 50, { ht: 0.94, build: 'slim', hairStyle: 'bowl', hair: '#33231a', skin: '#e3a877' }]
  ];
  var BASE_PIT = [
    ['B010', '바퀴', 'R', 'SD', 44, 50, 46, { ht: 0.92, build: 'slim', hairStyle: 'bowl', glasses: true, chair: true, hair: '#1e1710', skin: '#e3a877' }],
    ['B011', '노을', 'L', 'OV', 52, 48, 44, { ht: 1.02, build: 'mid', hairStyle: 'flat', hair: '#151210', skin: '#f0c39a' }],
    ['B012', '똘망', 'R', 'TQ', 46, 52, 48, { ht: 0.99, build: 'mid', hairStyle: 'spike', hair: '#5a3a1e', skin: '#c98a58' }],
    ['B013', '굴뚝', 'R', 'UN', 42, 50, 54, { ht: 1.05, build: 'big', hairStyle: 'buzz', hair: '#241a12', skin: '#a86a3f' }]
  ];

  /* ============================================================
     2. 카드 모델
     ============================================================ */
  /* 등급 6개 — order 가 클수록 높은 등급(정렬·품질 계산에 쓴다) */
  var GRADE = {
    L: { nm: '레전드', order: 6 },
    P: { nm: '플래티넘', order: 5 },
    D: { nm: '다이아', order: 4 },
    G: { nm: '골드', order: 3 },
    S: { nm: '실버', order: 2 },
    B: { nm: '브론즈', order: 1 }
  };
  var GRADE_ORDER = ['L', 'P', 'D', 'G', 'S', 'B'];    /* 높은 등급 먼저 */
  var FORM_NAME = { OV: '오버핸드', TQ: '쓰리쿼터', SD: '사이드암', UN: '언더핸드' };
  var FORM_FULL = { OV: '오버', TQ: '쓰리쿼터', SD: '사이드', UN: '언더' };
  var FORM_ARM = { OV: 'over', TQ: 'three', SD: 'side', UN: 'under' };
  var BAT_NAME = { R: '우타', L: '좌타', S: '양타' };
  var HAND_NAME = { R: '우투', L: '좌투' };
  var POS_ORDER = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'P'];
  var FIELD_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];

  var CARDS = [];
  var BY_ID = {};

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h >>> 0;
  }
  function cl(v, a, b) { return v < a ? a : (v > b ? b : v); }
  var STAT_CAP = 120;            /* 카드 능력치 상한 — 훈련(15훈 × +2 = 최대 +30)과 강화(최대 +20)를 더해도 잘리지 않는 값.
                                    레전드 99 + 15훈(+30) + 5강(+20) = 149 → 120, 골드 70 + 30 + 20 = 120.
                                    엔진 매핑 rat() 도 이 상한까지 받는다 (BUILD 2026-12-10.6) */
  /* 다이아·플래티넘·레전드 카드의 능력치 일괄 상향 (BUILD 2026-12-14.2 · 지시 38·39·40·42·43)
     · 다이아 +2, 플래티넘·레전드 +5 (지시 42·43 "플래티넘과 레전드는 스탯 3씩 더올려" → 2+3)
     카드 표(원본)는 그대로 두고 카드를 만드는 mkBatter/mkPitcher 와 파생 수비력(fieldRating)에서만 더한다.
     → 보관함·라인업·팩·상대 덱·OVR 이 모두 같은 값을 본다. 훈련·강화 위에 그대로 쌓인다. */
  var GRADE_STAT_BONUS = { D: 2, P: 5, L: 5 };
  function gradeStatBonus(g) { return GRADE_STAT_BONUS[g] || 0; }

  /* 영문 풀네임 → 화면용 짧은 이름 (Ohtani, Witt Jr., De La Cruz …) */
  function shortName(full) {
    var parts = String(full).replace(/\s+/g, ' ').trim().split(' ');
    if (parts.length <= 1) return full;
    var head = parts.slice();
    if (/^(Jr\.|Sr\.|II|III|IV)$/.test(head[head.length - 1])) {
      head = head.slice(0, -1);
      var last = head.pop();
      var nm = last;
      while (head.length > 1 && /^(De|La|Le|Van|Von|Del|Della|Di|Da|St\.|Mac)$/i.test(head[head.length - 1])) {
        nm = head.pop() + ' ' + nm;
      }
      return nm + ' ' + parts[parts.length - 1];
    }
    var tail = head.pop();
    while (head.length > 1 && /^(De|La|Le|Van|Von|Del|Della|Di|Da|St\.|Mac)$/i.test(head[head.length - 1])) {
      tail = head.pop() + ' ' + tail;
    }
    return tail;
  }

  /* 수비력(투수는 구위 기반) — 원본 표에 없는 값이라 등급·포지션·주루로 만든다 */
  function fieldRating(grade, pos, spd) {
    var base = ({ L: 70, P: 66, D: 62, G: 60, S: 52, B: 44 })[grade] || 44;
    var adj = { C: 8, SS: 6, CF: 4, '2B': 3, '3B': 2, RF: 0, LF: 0, '1B': -2, DH: -10, P: 0 };
    /* 인자로 받은 주루가 이미 등급 보너스를 입은 값이므로, 기준값에도 같은 보너스를 더해
       수비력도 다른 능력치와 똑같이 +2 가 된다 (effCard·cardWithBonus 가 다시 계산해도 동일) */
    return Math.round(cl(base + gradeStatBonus(grade) + (adj[pos] || 0) + ((spd || 50) - 50) * 0.15, 40, STAT_CAP));
  }

  function mkBatter(row, isBase) {
    var gb = gradeStatBonus(row[2]);
    var c = {
      id: row[0], nm: row[1], g: row[2], pos: row[3], bat: row[4],
      pow: (+row[5] || 0) + gb, acc: (+row[6] || 0) + gb, spd: (+row[7] || 0) + gb, kind: 'bat', base: !!isBase
    };
    c.hand = c.bat;
    c.fld = fieldRating(c.g, c.pos, c.spd);
    c.short = shortName(c.nm);
    if (isBase) c.vis = row[8];
    return c;
  }
  function mkPitcher(row, isBase) {
    var gb = gradeStatBonus(row[2]);
    var c = {
      id: row[0], nm: row[1], g: row[2], pos: 'P', hand: row[3], form: row[4],
      velo: (+row[5] || 0) + gb, stuff: (+row[6] || 0) + gb, brk: (+row[7] || 0) + gb, kind: 'pit', base: !!isBase
    };
    c.fld = fieldRating(c.g, 'P', 50);
    c.short = shortName(c.nm);
    if (isBase) c.vis = row[8];
    return c;
  }

  BAT.forEach(function (r) { CARDS.push(mkBatter(r, false)); });
  PIT.forEach(function (r) { CARDS.push(mkPitcher(r, false)); });
  var BASE_CARDS = [];
  BASE_BAT.forEach(function (r) {
    var c = mkBatter([r[0], r[1], 'B', r[2], r[3], r[4], r[5], r[6]], false);
    c.base = true; c.vis = r[7];
    BASE_CARDS.push(c); CARDS.push(c);
  });
  BASE_PIT.forEach(function (r) {
    var c = mkPitcher([r[0], r[1], 'B', r[2], r[3], r[4], r[5], r[6]], false);
    c.base = true; c.vis = r[7];
    BASE_CARDS.push(c); CARDS.push(c);
  });
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  var TOTAL = CARDS.length;
  var POOL_TOTAL = BAT.length + PIT.length;    /* 610장 — 기본 13명(동네 꼬마들)은 이 밖의 카드 */
  var POOL = { L: [], P: [], D: [], G: [], S: [], B: [] };
  CARDS.forEach(function (c) { (POOL[c.g] = POOL[c.g] || []).push(c); });

  function byId(id) { return BY_ID[id] || (typeof CPU_BY_ID !== 'undefined' && CPU_BY_ID[id]) || null; }
  function owned(id) { return state.owned[id] || 0; }
  function ownedCount() { return Object.keys(state.owned).filter(function (k) { return state.owned[k] > 0; }).length; }
  /* 610장 풀 기준 보유 수 — 시작 기본 13명(동네 꼬마들)은 따로 센다 */
  function baseOwnedCount() { return BASE_CARDS.filter(function (c) { return owned(c.id) > 0; }).length; }
  function ownedPoolCount() { return Math.max(0, ownedCount() - baseOwnedCount()); }

  /* ---------- 카드 얼굴(아이 그림) — 200장 모두 고유하게 ---------- */
  var SKIN = ['#f6d0a6', '#f0c39a', '#e3a877', '#d29a63', '#c98a58', '#a86a3f', '#8a5432'];
  var HAIR = ['#2b1b12', '#151210', '#33231a', '#5a3a1e', '#6b3f1c', '#c8a06a', '#1e1710', '#241a12'];
  var HAIRS = ['flat', 'buzz', 'spike', 'bowl', 'curly', 'pony'];
  var WOOD = ['#dcae72', '#e8d5a8', '#b9834a', '#a9682f', '#c98a4e', '#8b5a2b', '#efe2c4'];
  var TAPE = ['#2f5fbf', '#d9452f', '#151210', '#f0e6c2', '#3d5a8c', '#c33a26'];

  function visualFor(c, salt) {
    if (c.vis) {
      return {
        ht: c.vis.ht, build: c.vis.build, hairStyle: c.vis.hairStyle, glasses: !!c.vis.glasses,
        capBack: !!c.vis.capBack, chair: !!c.vis.chair,
        cap: '#2f5fbf', hair: c.vis.hair, skin: c.vis.skin,
        tee: '#e8effb', jean: '#3d5a8c', sleeve: '#2f5fbf'
      };
    }
    var h = hash(c.id + (salt || ''));
    var tall = ({ C: 1.06, '1B': 1.11, '3B': 1.06, SS: 0.97, '2B': 0.96, LF: 1.00, CF: 1.00, RF: 1.01, DH: 1.03, P: 1.02 })[c.pos] || 1;
    var jitter = ((h % 11) - 5) / 100;
    var build = (c.pos === '1B' || c.pos === 'DH') ? ((h >>> 2) % 3 === 0 ? 'mid' : 'big')
      : (c.pos === 'SS' || c.pos === '2B' || c.pos === 'CF') ? ((h >>> 2) % 4 === 0 ? 'mid' : 'slim') : 'mid';
    return {
      ht: Math.round((tall + jitter) * 100) / 100,
      build: build,
      hairStyle: HAIRS[(h >>> 5) % HAIRS.length],
      glasses: (h >>> 9) % 9 === 0,
      capBack: (h >>> 12) % 5 === 0,
      chair: false,
      cap: '#2f5fbf',
      hair: HAIR[(h >>> 14) % HAIR.length],
      skin: SKIN[(h >>> 17) % SKIN.length],
      tee: '#e8effb', jean: '#3d5a8c', sleeve: '#2f5fbf'
    };
  }
  function visOf(c) {
    var v = visualFor(c);
    v.n = c.short;
    return v;
  }
  function batStyleFor(c) {
    var h = hash(c.id + 'bat');
    return {
      wood: WOOD[(h >>> 2) % WOOD.length],
      tape: TAPE[(h >>> 5) % TAPE.length],
      len: 0.86 + ((h >>> 8) % 30) / 100,
      thick: 0.90 + ((h >>> 11) % 22) / 100,
      handY: (((h >>> 14) % 9) - 4) / 100,
      wag: 0.006 + ((h >>> 17) % 5) / 100,
      wagRate: 1.2 + ((h >>> 19) % 24) / 10,
      lean: (((h >>> 21) % 8) - 4) / 100,
      spread: ((h >>> 23) % 4) / 100,
      crouch: 0.010 + ((h >>> 25) % 4) / 100,
      follow: (((h >>> 27) % 7) - 3) / 10,
      swingDur: 0.80 + ((h >>> 29) % 40) / 100
    };
  }

  /* ============================================================
     3. 보관함 상태 (보유 수량 · 팩 · 라인업)
     ============================================================ */
  var KEY = 'byb.cardstate.v1';
  /* packs 는 예전 저장과의 호환을 위해 남긴 합계값. 실제 지급·개봉은 팩 종류별 packsBy 로 한다. */
  var state = { owned: {}, packs: 0, packsBy: { bronze: 0, silver: 0, gold: 0, silvergold: 0, diamond: 0, platinum: 0, legend: 0, choice_bronze: 0, choice_silver: 0, choice_gold: 0, choice_diamond: 0, choice_platinum: 0, choice_legend: 0 }, packSel: '', lineup: null, signedIn: false, admin: false, lastCheckin: '',
    points: 0, retrain: 0, rtPaid: null, train: {},
    /* 스타(⭐) — 포인트와 별도인 상점 재화. 상점에서 브론즈·실버·골드 랜덤팩을 산다 */
    stars: 0,
    /* 특수 지그재그 공 — 상점에서 사서 투구할 때 1개씩 쓰는 특수구 */
    zigzagBalls: 0,
    /* 다른 특수 공 보유 수량 (BUILD 2026-12-21.2 · 지시 54)
       specBalls[FIRE|FREEZE|CORK|SPIT|ELEV|SLOMO|CRAZY|LAUGH] — 지그재그(ZIG)는 기존 zigzagBalls */
    specBalls: {},
    /* 3시간 접속 보상 — 마지막으로 받은 시각(ms). 3시간이 지나야 다음 1회분 */
    lastLoginRewardAt: 0,
    /* 카드 강화 — enh[카드ID] = { lv: 0~5, add: { 파워/정확/주루 | 구속/구위/변화 } } */
    enh: {},
    /* 선발 로테이션 — rest[카드ID] = 남은 휴식 경기 수(0~3) */
    rest: {},
    /* 랭킹 마스터 포인트 일일 한도 — KST 날짜(masterPtsDay)마다 1,000P까지 */
    masterPtsDay: '', masterPtsToday: 0,
    /* 랭킹 마스터 스타 일일 한도 — KST 날짜(masterStarDay)마다 500⭐까지 (1승 50⭐) */
    masterStarDay: '', masterStarToday: 0,
    /* 지갑(포인트·스타) 마지막 변동 시각 — 기기·서버 중 나중 것 하나를 남기는 기준 (BUILD 2026-12-11.5) */
    walletAt: 0,
    /* 동전게임 전적 — w 승 / l 패 / by 재화별 배팅·손익 합계 / last 최근 결과 20건
       (BUILD 2026-12-11.5 · 재화별 합계와 20건 보관은 2026-12-11.8) */
    coin: coinZero(),
    /* 📢 오늘의 공고 닫기 보상 (BUILD 2026-12-11.10)
       claim: { 'notice261211': 수령시각 } · buehrle: { at: 준 시각, used: 쓴 시각 } */
    notice: null,
    /* 카드·팩·라인업 마지막 변동 시각 — DB가 더 나중에 바뀌었으면 서버를 정본으로 따른다
       (임예잡기 레전드 압수처럼 관리자가 DB에서 지운 결과가 폰에서 되살아나지 않게 · BUILD 2026-12-11.10) */
    cardsAt: 0 };
  /* 지갑 값이 실제로 바뀌었는지 비교하는 스냅숏 — saveLocal 에서 갱신한다 */
  var walletSnap = { p: null, s: null };
  /* 카드·팩·라인업 내용 지문 — 실제로 바뀜 때만 cardsAt 을 올린다(지갑 walletAt 과 같은 원리) */
  var cardsSnap = null;
  function cardsSig() {
    var own = Object.keys(state.owned).sort().map(function (k) { return k + ':' + (state.owned[k] | 0); }).join(',');
    var pk = PACK_ORDER.map(function (t) { return (state.packsBy[t] | 0); }).join(',');
    var l = state.lineup;
    var lu = l ? [
      (l.order || []).map(function (s) { return s && s.id; }).join('/'),
      (l.bench || []).join('/'), (l.start || []).join('/'), (l.bull || []).join('/')
    ].join('|') : '';
    return own + '#' + pk + '#' + lu;
  }

  /* ---------- 카드팩 13종 (뽑기팩 7 · 선수 선택팩 6) ----------
     브론즈 팩        = 브론즈만                            (쉬움 승리 보상)
     브론즈·실버 팩   = 브론즈 + 실버 28%                   (보통·어려움 승리 보상 · 매일 출석 보상)
     브론즈·실버·골드 = 브론즈 45 · 실버 35 · 골드 20%   (2026-12-11.4: 다이아 이상 제외)
                        (매우 어려움 승리 보상 · 주간 미션 · 관리자 선물)
     실버·골드·다이아 = 실버 75 · 골드 20 · 다이아 5% (상점 2,000⭐ 전용)
     다이아 팩        = 다이아 78 · 플래티넘 20 · 레전드 2%
     플래티넘 팩      = 플래티넘 88 · 다이아 10 · 레전드 2%
     레전드 팩        = 레전드만 (관리자 선물 전용)
     선택팩(choice_*) = 그 등급 안에서 원하는 선수 1명을 직접 고른다 (관리자 선물 전용) */
  var PACKS = {
    bronze: { id: 'bronze', nm: '브론즈 팩', tag: '브론즈', grades: [['B', 1]], note: '브론즈만' },
    silver: { id: 'silver', nm: '브론즈·실버 팩', tag: '브론즈·실버', grades: [['S', 0.28], ['B', 0.72]], note: '실버 28%' },
    gold: { id: 'gold', nm: '브론즈·실버·골드 팩', tag: '브론즈·실버·골드', grades: [['G', 0.20], ['S', 0.35], ['B', 0.45]], note: '골드 20%' },
    silvergold: { id: 'silvergold', nm: '실버·골드·다이아 팩', tag: '실버·골드·다이아', grades: [['D', 0.05], ['G', 0.20], ['S', 0.75]], note: '실버 75% · 골드 20% · 다이아 5%' },
    diamond: { id: 'diamond', nm: '다이아 팩', tag: '다이아', grades: [['L', 0.02], ['P', 0.20], ['D', 0.78]], note: '다이아 78% · 플래티넘 20%' },
    platinum: { id: 'platinum', nm: '플래티넘 팩', tag: '플래티넘', grades: [['L', 0.02], ['D', 0.10], ['P', 0.88]], note: '플래티넘 88%' },
    legend: { id: 'legend', nm: '레전드 팩', tag: '레전드', grades: [['L', 1]], note: '레전드만' },
    /* 선택팩 — 그 등급 안에서 원하는 선수 1명을 직접 고른다 (관리자 선물 전용) */
    choice_bronze: { id: 'choice_bronze', nm: '브론즈 선수 선택팩', tag: '선수 선택·브론즈', grades: [['B', 1]], note: '브론즈 1명 선택', choice: 'B' },
    choice_silver: { id: 'choice_silver', nm: '실버 선수 선택팩', tag: '선수 선택·실버', grades: [['S', 1]], note: '실버 1명 선택', choice: 'S' },
    choice_gold: { id: 'choice_gold', nm: '골드 선수 선택팩', tag: '선수 선택·골드', grades: [['G', 1]], note: '골드 1명 선택', choice: 'G' },
    choice_diamond: { id: 'choice_diamond', nm: '다이아 선수 선택팩', tag: '선수 선택·다이아', grades: [['D', 1]], note: '다이아 1명 선택', choice: 'D' },
    choice_platinum: { id: 'choice_platinum', nm: '플래티넘 선수 선택팩', tag: '선수 선택·플래티넘', grades: [['P', 1]], note: '플래티넘 1명 선택', choice: 'P' },
    choice_legend: { id: 'choice_legend', nm: '레전드 선수 선택팩', tag: '선수 선택·레전드', grades: [['L', 1]], note: '레전드 1명 선택', choice: 'L' }
  };
  var PACK_ORDER = ['bronze', 'silver', 'gold', 'silvergold', 'diamond', 'platinum', 'legend',
    'choice_bronze', 'choice_silver', 'choice_gold', 'choice_diamond', 'choice_platinum', 'choice_legend'];
  function zeroPacks() {
    var o = {};
    PACK_ORDER.forEach(function (t) { o[t] = 0; });
    return o;
  }
  function syncPacks() {
    state.packs = PACK_ORDER.reduce(function (n, t) { return n + (state.packsBy[t] | 0); }, 0);
  }
  function normPacks(raw) {
    var out = zeroPacks();
    if (raw && typeof raw === 'object') {
      PACK_ORDER.forEach(function (t) { out[t] = Math.max(0, Math.round(+raw[t] || 0)); });
      /* 예전 '하드 팩'(실버 55%) 저장은 골드 팩으로 옮긴다 */
      var hard = Math.max(0, Math.round(+raw.hard || 0));
      if (hard) out.gold = Math.max(out.gold, hard);
    }
    return out;
  }
  function addPack(type, n) {
    var t = PACKS[type] ? type : 'silver';
    state.packsBy[t] = Math.max(0, (state.packsBy[t] | 0) + (n === undefined ? 1 : n));
    syncPacks();
    return t;
  }
  function currentPackType() {
    if (state.packSel && PACKS[state.packSel] && (state.packsBy[state.packSel] | 0) > 0) return state.packSel;
    for (var i = 0; i < PACK_ORDER.length; i++) if ((state.packsBy[PACK_ORDER[i]] | 0) > 0) return PACK_ORDER[i];
    return state.packSel && PACKS[state.packSel] ? state.packSel : 'silver';
  }
  /* 난이도별 승리 보상 — 쉬움 브론즈 / 보통·어려움 브론즈·실버 / 매우 어려움 브론즈·실버·골드 */
  function difficultyPack(diff) { return diff >= 3 ? 'gold' : diff === 0 ? 'bronze' : 'silver'; }

  /* ---------- 특수 공 전체 (BUILD 2026-12-21.2 · 지시 54) ----------
     "다른 특수 공들도 상점에서 살 수 있고 플레이 중에도 살 수 있게"
     · 지그재그(ZIG)는 기존 zigzagBalls/zigzag 상품, 나머지 8종은 specBalls 에 쌓인다.
     · 상점(타이틀)·경기 중 특수구 상점(수비 투구 중) 모두 이 표 하나를 쓴다.
     · 던지는 방식은 기존 특수구(SPECIALS)와 같다 — 장전하면 다음 투구 1개 소모, PvP 도 같음. */
  var SPEC_BALLS = {
    ZIG: { k: 'ZIG', shop: 'zigzag', nm: '지그재그 공', em: '⚡', cur: 'points', price: 200,
      desc: '좌우로 크게 갈지자로 휜다 · 타격 정확도 −0.13', tag: '200 포인트' },
    FIRE: { k: 'FIRE', shop: 'fire', nm: '파이어볼', em: '🔥', cur: 'points', price: 400,
      desc: '불꽃 강속구 · 가장 빠르게 꽂힌다 · 타격 정확도 −0.26', tag: '400 포인트' },
    FREEZE: { k: 'FREEZE', shop: 'freeze', nm: '빅 프리즈', em: '❄️', cur: 'points', price: 350,
      desc: '홈 앞에서 공이 얼어붙는다 · 타격 정확도 −0.45', tag: '350 포인트' },
    CORK: { k: 'CORK', shop: 'cork', nm: '코크스크류', em: '🌀', cur: 'points', price: 300,
      desc: '나선으로 감기며 휜다 · 타격 정확도 −0.16', tag: '300 포인트' },
    SPIT: { k: 'SPIT', shop: 'spit', nm: '스피트볼', em: '💧', cur: 'points', price: 250,
      desc: '홈 앞에서 뚝 떨어진다 · 타격 정확도 −0.14', tag: '250 포인트' },
    ELEV: { k: 'ELEV', shop: 'elev', nm: '엘리베이터', em: '🛗', cur: 'points', price: 250,
      desc: '떴다가 뚝 떨어진다 · 타격 정확도 −0.11', tag: '250 포인트' },
    SLOMO: { k: 'SLOMO', shop: 'slomo', nm: '슬로모', em: '🐢', cur: 'points', price: 200,
      desc: '아주 느린 공 · 타이밍을 빼앗는다', tag: '200 포인트' },
    CRAZY: { k: 'CRAZY', shop: 'crazy', nm: '크레이지볼', em: '🎈', cur: 'points', price: 350,
      desc: '흔들리며 야수들이 혼란 · 타격 정확도 −0.20', tag: '350 포인트' },
    LAUGH: { k: 'LAUGH', shop: 'laugh', nm: '러핑볼', em: '🤣', cur: 'points', price: 200,
      desc: '갸웃갸웃 웃음소리가 나는 공 · 타격 정확도 −0.09', tag: '200 포인트' }
  };
  var SPEC_KEYS = ['ZIG', 'FIRE', 'FREEZE', 'CORK', 'SPIT', 'ELEV', 'SLOMO', 'CRAZY', 'LAUGH'];
  var SPEC_POWER_KEYS = ['FIRE', 'FREEZE', 'CORK', 'SPIT', 'ELEV', 'SLOMO', 'CRAZY', 'LAUGH'];

  /* ---------- 상점 (🛒) ----------
     재분배권 = 재훈련권 1장 · 특수 공 9종(지그재그 + 파이어볼·빅프리즈·코크스크류·스피트볼·엘리베이터·슬로모·크레이지볼·러핑볼) · 랜덤팩 2종
     값은 포인트(P)와 스타(⭐) 두 재화로 나뉜다. */
  var SHOP = {
    retrain: {
      key: 'retrain', nm: '재분배권', em: '🎟', cur: 'points', price: 500, amount: 1,
      desc: '훈련 배분을 새로 굴립니다 · 재훈련권 1장', tag: '500 포인트'
    },
    zigzag: {
      key: 'zigzag', nm: '특수 지그재그 공', em: '⚡', cur: 'points', price: 200, amount: 1, spec: 'ZIG',
      desc: '좌우로 크게 휘는 특수구 1개 · 투구 1회마다 1개 사용', tag: '200 포인트'
    },
    fire: {
      key: 'fire', nm: '파이어볼', em: '🔥', cur: 'points', price: 400, amount: 1, spec: 'FIRE',
      desc: '불꽃 강속구 · 가장 빠르게 꽂힌다 · 투구 1회마다 1개 사용', tag: '400 포인트'
    },
    freeze: {
      key: 'freeze', nm: '빅 프리즈', em: '❄️', cur: 'points', price: 350, amount: 1, spec: 'FREEZE',
      desc: '홈 앞에서 공이 얼어붙는다 · 투구 1회마다 1개 사용', tag: '350 포인트'
    },
    cork: {
      key: 'cork', nm: '코크스크류', em: '🌀', cur: 'points', price: 300, amount: 1, spec: 'CORK',
      desc: '나선으로 감기며 휜다 · 투구 1회마다 1개 사용', tag: '300 포인트'
    },
    spit: {
      key: 'spit', nm: '스피트볼', em: '💧', cur: 'points', price: 250, amount: 1, spec: 'SPIT',
      desc: '홈 앞에서 뚝 떨어진다 · 투구 1회마다 1개 사용', tag: '250 포인트'
    },
    elev: {
      key: 'elev', nm: '엘리베이터', em: '🛗', cur: 'points', price: 250, amount: 1, spec: 'ELEV',
      desc: '떴다가 뚝 떨어진다 · 투구 1회마다 1개 사용', tag: '250 포인트'
    },
    slomo: {
      key: 'slomo', nm: '슬로모', em: '🐢', cur: 'points', price: 200, amount: 1, spec: 'SLOMO',
      desc: '아주 느린 공 · 타이밍을 빼앗는다 · 투구 1회마다 1개 사용', tag: '200 포인트'
    },
    crazy: {
      key: 'crazy', nm: '크레이지볼', em: '🎈', cur: 'points', price: 350, amount: 1, spec: 'CRAZY',
      desc: '흔들리며 야수들이 혼란 · 투구 1회마다 1개 사용', tag: '350 포인트'
    },
    laugh: {
      key: 'laugh', nm: '러핑볼', em: '🤣', cur: 'points', price: 200, amount: 1, spec: 'LAUGH',
      desc: '갸웃갸웃 웃음소리가 나는 공 · 투구 1회마다 1개 사용', tag: '200 포인트'
    },
    goldpack: {
      key: 'goldpack', nm: '브론즈·실버·골드 랜덤팩', em: '🎁', cur: 'stars', price: 1000, amount: 1, pk: 'gold',
      desc: '브론즈 45 · 실버 35 · 골드 20%', tag: '1,000 스타'
    },
    sgpack: {
      key: 'sgpack', nm: '실버·골드·다이아 랜덤팩', em: '💎', cur: 'stars', price: 2000, amount: 1, pk: 'silvergold',
      desc: '실버 75 · 골드 20 · 다이아 5% — 실버 이상 확정', tag: '2,000 스타'
    }
  };
  var SHOP_ORDER = ['retrain', 'zigzag', 'fire', 'freeze', 'cork', 'spit', 'elev', 'slomo', 'crazy', 'laugh', 'goldpack', 'sgpack'];

  /* ---------- 매일 출석 (KST 하루 1회 · 브론즈·실버 팩 1개) ---------- */
  function todayKST() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch (e) {
      var d = new Date(Date.now() + 9 * 3600 * 1000);
      return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    }
  }
  /* 오늘이 아직이면 브론즈·실버 팩 1개를 주고 true. 이미 받았거나 게스트면 false. */
  function checkDaily() {
    if (!state.signedIn) return false;
    var today = todayKST();
    if (state.lastCheckin === today) return false;
    state.lastCheckin = today;
    addPack('silver', 1);
    saveLocal();
    emit();
    updateCounters();
    return true;
  }
  /* 관리자 선물 수령 — 팩 종류별로 더한다 */
  function giftPacks(type, n) {
    var t = addPack(type, n === undefined ? 1 : (n | 0));
    saveLocal();
    emit();
    updateCounters();
    if (el('packSheet') && el('packSheet').classList.contains('show')) renderPackTypes();
    return { type: t, nm: PACKS[t].nm, n: Math.max(1, n | 0) };
  }

  /* ---------- 📢 오늘의 공고 닫기 보상 (BUILD 2026-12-11.10) ----------
     사용자 지시 2026-12-11: "그 공고 지우면 특별히 선물을 준다고 다이아 랜덤팩을 줘
     그리고 거기서 buehrle 줘"
       · 공고를 닫으면 다이아 팩(다이아 랜덤팩) 1개 — 계정(기기)당 1회 (notice261211)
       · 그 팩에서만 Mark Buehrle(P146 · 다이아) 확정. 상점·선물 등 다른 다이아 팩 확률은 그대로. */
  var NOTICE_ID = 'notice261211';
  var BUEHRLE_ID = 'P146';
  function noticeOf() {
    var n = state.notice;
    if (!n || typeof n !== 'object') n = state.notice = {};
    if (!n.claim || typeof n.claim !== 'object') n.claim = {};
    if (!n.buehrle || typeof n.buehrle !== 'object') n.buehrle = { at: 0, used: 0 };
    return n;
  }
  function noticeClaimed() { var n = noticeOf(); return Math.max(0, Math.round(+n.claim[NOTICE_ID] || 0)) > 0; }
  /* 대기 중인 Buehrle — 준 시각(at)보다 쓴 시각(used)이 앞서면 이미 소진된 것으로 본다 */
  function buehrlePending() {
    var b = noticeOf().buehrle;
    var at = Math.max(0, Math.round(+b.at || 0)), used = Math.max(0, Math.round(+b.used || 0));
    return at > 0 && used < at;
  }
  /* 공고를 닫을 때 부른다 — 이미 받은 계정은 아무것도 주지 않는다(중복 지급 방지) */
  function noticeClaim() {
    var n = noticeOf();
    if (noticeClaimed()) return { ok: false, already: true, nm: PACKS.diamond.nm };
    var now = Date.now();
    n.claim[NOTICE_ID] = now;
    n.buehrle.at = Math.max(Math.round(+n.buehrle.at || 0), now);   /* 다음 다이아 팩에서 Buehrle 확정 */
    saveLocal();
    giftPacks('diamond', 1);                 /* 다이아 랜덤팩 1개 — 저장·클라우드 푸시까지 여기서 */
    return { ok: true, already: false, nm: PACKS.diamond.nm, buehrle: BUEHRLE_ID };
  }
  /* 다이아 팩을 뽑는 순간 대기 플래그를 소진하고 Buehrle 카드를 돌려준다 */
  function takeBuehrle(type) {
    if (type !== 'diamond' || !buehrlePending()) return null;
    var c = byId(BUEHRLE_ID);
    if (!c) return null;
    var b = noticeOf().buehrle;
    b.used = Math.max(Date.now(), Math.round(+b.at || 0) + 1);
    return c;
  }
  function noticeState() {
    var n = noticeOf();
    return {
      claim: Object.assign({}, n.claim),
      buehrle: { at: Math.max(0, Math.round(+n.buehrle.at || 0)), used: Math.max(0, Math.round(+n.buehrle.used || 0)) }
    };
  }
  /* 서버(stats.notice)와 합치기 — 수령 플래그는 한 번 켜지면 유지,
     Buehrle 대기는 준 시각이 더 나중이고 아직 안 쓴 경우에만 살아난다 */
  function mergeNotice(rn) {
    if (!rn || typeof rn !== 'object') return false;
    var n = noticeOf(), ch = false;
    if (rn.claim && typeof rn.claim === 'object') {
      var at = Math.max(0, Math.round(+rn.claim[NOTICE_ID] || 0));
      if (at && !Math.round(+n.claim[NOTICE_ID] || 0)) { n.claim[NOTICE_ID] = at; ch = true; }
    }
    if (rn.buehrle && typeof rn.buehrle === 'object') {
      var rat = Math.max(0, Math.round(+rn.buehrle.at || 0));
      var rus = Math.max(0, Math.round(+rn.buehrle.used || 0));
      if (rat > Math.round(+n.buehrle.at || 0)) { n.buehrle.at = rat; ch = true; }
      if (rus > Math.round(+n.buehrle.used || 0)) { n.buehrle.used = rus; ch = true; }
    }
    return ch;
  }

  /* ---------- 카드 평균 능력치(OVR) ---------- */
  function ovrOf(c) {
    if (!c) return 0;
    c = effCard(c);
    return c.kind === 'pit'
      ? Math.round(((+c.velo || 0) + (+c.stuff || 0) + (+c.brk || 0)) / 3)
      : Math.round(((+c.pow || 0) + (+c.acc || 0) + (+c.spd || 0)) / 3);
  }
  function ovrById(id) { return ovrOf(byId(id)); }
  var ready = false;
  var quiet = false;
  var onChange = null;

  /* 라인업 = 타자 9명(8수비 + 지명타자) / 후보 3명 / 선발 4명 / 불펜 4명 */
  var POS_SLOT = ['CF', '2B', '1B', 'SS', 'C', '3B', 'LF', 'RF', 'DH'];
  function defaultLineup() {
    return {
      order: [
        { id: 'B001', pos: 'CF' }, { id: 'B002', pos: '2B' }, { id: 'B003', pos: '1B' },
        { id: 'B004', pos: 'SS' }, { id: 'B005', pos: 'C' }, { id: 'B006', pos: '3B' },
        { id: 'B007', pos: 'LF' }, { id: 'B008', pos: 'RF' }, { id: 'B009', pos: 'DH' }
      ],
      bench: [],
      start: ['B010', 'B011', 'B012'],
      bull: ['B013']
    };
  }
  function pitQuality(c) { return (c.velo + c.stuff + c.brk) * GRADE[c.g].order; }
  function batQuality(c) { return (c.pow + c.acc + c.spd) * GRADE[c.g].order; }

  /* 보유 카드에서 쓸 만한 라인업을 자동으로 짠다 (기본 13명 · 관리자 전체 보유 모두 대응) */
  function autoLineup() {
    var ownedBat = CARDS.filter(function (c) { return c.kind === 'bat' && owned(c.id) > 0; })
      .sort(function (a, b) { return batQuality(b) - batQuality(a); });
    var ownedPit = CARDS.filter(function (c) { return c.kind === 'pit' && owned(c.id) > 0; })
      .sort(function (a, b) { return pitQuality(b) - pitQuality(a); });
    var used = {};
    var order = [];
    POS_SLOT.forEach(function (pos) {
      var pick = null;
      if (pos !== 'DH') { pick = ownedBat.filter(function (c) { return !used[c.id] && c.pos === pos; })[0]; }
      if (!pick) pick = ownedBat.filter(function (c) { return !used[c.id]; })[0];
      if (pick) { used[pick.id] = 1; order.push({ id: pick.id, pos: pos }); }
    });
    var rest = ownedBat.filter(function (c) { return !used[c.id]; });
    var bench = rest.slice(0, 3).map(function (c) { return c.id; });
    var start = ownedPit.slice(0, 4).map(function (c) { return c.id; });
    var bull = ownedPit.slice(4, 8).map(function (c) { return c.id; });
    if (!bull.length && start.length > 1) bull = [start.pop()];      /* 불펜이 비면 선발 한 명을 내린다 */
    return { order: order, bench: bench, start: start, bull: bull };
  }
  function sanitizeOwned(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var c = byId(k);
      var n = Math.round(+raw[k] || 0);
      if (c && n > 0) out[k] = Math.min(n, 999);
    });
    return out;
  }
  function sanitizeLineup(raw) {
    var src = raw && raw.order;
    if (!Array.isArray(src) || src.length !== 9) return null;
    var seenPos = {}, seenId = {};
    var out = [];
    for (var i = 0; i < 9; i++) {
      var it = src[i] || {};
      var c = byId(it.id);
      if (!c || c.kind !== 'bat') return null;            /* 타순은 타자 카드 9장 */
      var pos = (it.pos === 'P' || !it.pos) ? 'DH' : it.pos;   /* 예전 라인업의 투수 자리는 지명타자로 */
      if (FIELD_POS.indexOf(pos) < 0 && pos !== 'DH') return null;
      if (seenPos[pos] || seenId[c.id]) return null;
      seenPos[pos] = 1; seenId[c.id] = 1;
      out.push({ id: c.id, pos: pos });
    }
    if (Object.keys(seenPos).length !== 9) return null;
    function idList(arr, max, kind) {
      var res = [];
      (Array.isArray(arr) ? arr : []).forEach(function (x) {
        var id = (x && x.id) ? x.id : x;
        var c = byId(id);
        if (!c || c.kind !== kind || seenId[c.id] || res.length >= max) return;
        seenId[c.id] = 1;
        res.push(c.id);
      });
      return res;
    }
    var bench = idList(raw.bench, 3, 'bat');
    var start = idList(raw.start, 4, 'pit');
    var bull = idList(raw.bull, 4, 'pit');
    return { order: out, bench: bench, start: start, bull: bull };
  }
  function sanitizeTrain(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var c = byId(k);
      var rec = raw[k];
      if (!c || !rec || typeof rec !== 'object') return;
      var lv = Math.max(0, Math.min(trainMaxOf(c), Math.round(+rec.lv || 0)));
      if (!lv) return;
      var add = {}, sum = 0;
      trainPool(c).forEach(function (p) {
        var v = Math.max(0, Math.round(+(rec.add && rec.add[p]) || 0));
        if (v) { add[p] = v; sum += v; }
      });
      /* 저장된 배분 합이 훈수×2 ~ 훈수×3 범위를 벗어나면(변조·깨진 저장) 버리고 다시 굴린다.
         훈수×3 은 2026-12-11.11 까지의 옛 훈련분 — 그대로 살려 둔다(BUILD 2026-12-11.12). */
      if (sum < lv * TRAIN_UNIT || sum > lv * TRAIN_UNIT_OLD) {
        var re = rollAdd(c, lv * TRAIN_UNIT);
        add = re;
      }
      out[k] = { lv: lv, add: add };
    });
    return out;
  }
  function saveLocal() {
    try {
      /* 지갑(포인트·스타)이 실제로 바뀐 순간만 시각을 올린다 — 서버·다른 기기와
         합칠 때 "나중에 바뀐 쪽"을 가리는 기준 (BUILD 2026-12-11.5) */
      var p = pointsOf(), s = starsOf();
      if (walletSnap.p !== null && (p !== walletSnap.p || s !== walletSnap.s)) {
        state.walletAt = Math.max(Date.now(), Math.round(+state.walletAt || 0) + 1);
      }
      walletSnap.p = p; walletSnap.s = s;
      /* 카드·팩·라인업이 실제로 바뀌었으면 cardsAt 을 올린다 — 다음 접속·동기화에서
         DB와 시각을 견줘 누가 정본인지 가리는 기준 (BUILD 2026-12-11.10) */
      var cs = cardsSig();
      if (cardsSnap === null) cardsSnap = cs;
      else if (cs !== cardsSnap) {
        state.cardsAt = Math.max(Date.now(), Math.round(+state.cardsAt || 0) + 1);
        cardsSnap = cs;
      }
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) { }
  }
  function emit() { if (quiet) return; if (typeof onChange === 'function') { try { onChange(); } catch (e) { } } }

  function freshState() {
    state.owned = {};
    BASE_CARDS.forEach(function (c) { state.owned[c.id] = 1; });
    state.packsBy = zeroPacks();   // 게스트는 팩 없음 — 로그인 계정에만 웰컴팩을 준다
    syncPacks();
    state.lineup = autoLineup();
    state.enh = {};               // 강화 단계는 보유 카드에만 붙는다
    state.rest = {};              // 선발 로테이션 휴식 경기 수
    state.stars = 0;              // 스타 재화
    state.zigzagBalls = 0;        // 특수 지그재그 공
    state.specBalls = {};         // 다른 특수 공 보유 수량
    state.lastLoginRewardAt = 0;  // 3시간 접속 보상 시각
    state.walletAt = 0;           // 지갑 변동 시각
    state.coin = coinZero();      // 동전게임 전적
    state.notice = null;          // 📢 공고 닫기 보상 플래그 (2026-12-11.10)
    state.cardsAt = 0;            // 카드·팩 변동 시각
    walletSnap.p = null; walletSnap.s = null;
    cardsSnap = cardsSig();
    state.welcome = 1;                  // 첫 방문에만 안내 토스트
    saveLocal();
  }
  function loadLocal() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
    if (!raw || typeof raw !== 'object') { freshState(); return; }
    state.owned = sanitizeOwned(raw.owned);
    state.packsBy = normPacks(raw.packsBy);
    /* 예전 저장(팩 합계만)은 브론즈·실버 팩으로 옮긴다 */
    if (!state.packsBy.bronze && !state.packsBy.silver && !state.packsBy.gold && +raw.packs > 0) {
      state.packsBy.silver = Math.max(0, Math.round(+raw.packs || 0));
    }
    if (raw.lastCheckin) state.lastCheckin = String(raw.lastCheckin).slice(0, 10);
    /* 포인트 · 재훈련권 · 훈련 배분 */
    state.points = Math.max(0, Math.round(+raw.points || 0));
    state.retrain = Math.max(0, Math.round(+raw.retrain || 0));
    state.rtPaid = (raw.rtPaid === undefined || raw.rtPaid === null) ? null : Math.max(0, Math.round(+raw.rtPaid || 0));
    /* 스타 · 특수 지그재그 공 · 접속 보상 시각 */
    state.stars = Math.max(0, Math.round(+raw.stars || 0));
    state.zigzagBalls = Math.max(0, Math.round(+raw.zigzagBalls || 0));
    state.specBalls = sanitizeSpecBalls(raw.specBalls);
    state.lastLoginRewardAt = Math.max(0, Math.round(+raw.lastLoginRewardAt || 0));
    state.walletAt = Math.max(0, Math.round(+raw.walletAt || 0));
    /* 동전게임 전적 — 승·패 수, 재화별 합계, 최근 결과 20건을 남긴다.
       예전 저장(by 없음)은 남아 있는 최근 기록으로 재화별 합계를 되살린다. */
    state.coin = coinNorm(raw.coin);
    coinBackfill(state.coin);
    /* 📢 공고 닫기 보상 플래그 — 수령 1회·Buehrle 대기 상태를 기기에 남긴다 (2026-12-11.10) */
    if (raw.notice && typeof raw.notice === 'object') mergeNotice(raw.notice);
    else state.notice = null;
    walletSnap.p = pointsOf(); walletSnap.s = starsOf();
    state.train = sanitizeTrain(raw.train);
    state.enh = sanitizeEnh(raw.enh);
    state.rest = sanitizeRest(raw.rest);
    /* 랭킹 마스터 일일 포인트 — 저장된 날짜가 오늘이 아니면 0부터 */
    state.masterPtsDay = String(raw.masterPtsDay || '').slice(0, 10);
    state.masterPtsToday = Math.max(0, Math.round(+raw.masterPtsToday || 0));
    if (state.masterPtsDay !== todayKST()) { state.masterPtsDay = todayKST(); state.masterPtsToday = 0; }
    syncPacks();
    if (raw.packSel && PACKS[raw.packSel]) state.packSel = raw.packSel;
    state.cardsAt = Math.max(0, Math.round(+raw.cardsAt || 0));
    var lu = sanitizeLineup(raw.lineup);
    state.welcome = 0;
    if (!Object.keys(state.owned).length) { freshState(); return; }
    state.lineup = lu || autoLineup();
    // 라인업·후보·투수진에 미보유 카드가 섞여 있으면 다시 짠다
    var bad = state.lineup.order.concat(
      state.lineup.bench.map(function (id) { return { id: id }; }),
      state.lineup.start.map(function (id) { return { id: id }; }),
      state.lineup.bull.map(function (id) { return { id: id }; })
    ).some(function (s) { return !state.owned[s.id]; });
    if (bad) state.lineup = autoLineup();
    cardsSnap = cardsSig();
    saveLocal();
  }

  /* ============================================================
     3.5 포인트 · 훈련(최대 15훈) · 재훈련권
     · 승리 400P + (점수 차 × 200P), 패배 0P
     · 1훈 = (현재 훈수+1)×100P, 한 훈마다 총합 +2를 능력치에 무작위 배분 (BUILD 2026-12-11.12 · 이전은 +3)
     · 5승마다 재훈련권 1장 — 훈수·총합은 그대로, 배분만 새로 굴린다
     ============================================================ */
  var TRAIN_MAX = 15;            // 골드·다이아·플래티넘·레전드 카드 훈련 상한
  var TRAIN_MAX_SILVER = 10;     // 브론즈·실버 카드 상한 (10훈)
  /* 카드 등급별 훈련 상한 — 브론즈·실버는 10훈, 골드 이상은 15훈 */
  function trainMaxOf(c) {
    var card = (typeof c === 'string') ? byId(c) : c;
    return (card && card.g !== 'B' && card.g !== 'S') ? TRAIN_MAX : TRAIN_MAX_SILVER;
  }
  var TRAIN_UNIT = 2;            /* 훈련 1회 성공 시 능력치 총 상승량 (+2, BUILD 2026-12-11.12) */
  var TRAIN_UNIT_OLD = 3;        /* 2026-12-11.11 이전에 쌓인 훈련분의 1훈당 상승량 — 옛 저장값 검증용 */
  var PT_WIN = 400;
  var PT_DIFF = 200;          // 일반 경기: 점수 차 1점당 200P
  var PT_MASTER_DIFF = 10;    // 랭킹 마스터: 점수 차 1점당 10P (400 + 점수 차×10)
  var MASTER_DAY_CAP = 1000;  // 랭킹 마스터 포인트 하루(KST) 한도
  var PT_K = 20;              // 우리 투수가 삼진 1개당 20P
  var PT_HR = 30;             // 우리 타자 홈런 1개당 30P

  function trainPool(c) { return (c && c.kind === 'pit') ? ['velo', 'stuff', 'brk'] : ['pow', 'acc', 'spd']; }
  function statNm(k) { return ({ pow: '파워', acc: '정확', spd: '주루', velo: '구속', stuff: '구위', brk: '변화' })[k] || k; }
  function trainRec(id) { return (state.train && state.train[id]) || null; }
  function trainLv(id) { var t = trainRec(id); var mx = trainMaxOf(id); return t && t.lv > 0 ? Math.min(mx, t.lv | 0) : 0; }
  function trainAdd(id) {
    var t = trainRec(id), o = {};
    if (t && t.add) Object.keys(t.add).forEach(function (k) { var v = Math.round(+t.add[k] || 0); if (v > 0) o[k] = v; });
    return o;
  }
  /* 지금까지 훈련으로 오른 능력치 합 — 옛 훈련분(+3/훈)과 새 훈련분(+2/훈)이 섞여도 실제 값을 그대로 보여 준다 */
  function trainSum(id) {
    var a = trainAdd(id), s = 0;
    Object.keys(a).forEach(function (k) { s += a[k]; });
    return s;
  }
  function trainNextCost(id) { var lv = trainLv(id); return lv >= trainMaxOf(id) ? 0 : (lv + 1) * 100; }
  /* n점을 풀 안의 능력치에 무작위로 나눠 붙인다 (+2 몰빵 · +1/+1 모두 가능, 옛 훈련분은 +3 몰빵 · +2/+1 · +1/+1/+1) */
  function rollAdd(c, n) {
    var pool = trainPool(c), add = {};
    for (var i = 0; i < n; i++) {
      var k = pool[Math.floor(Math.random() * pool.length)];
      add[k] = (add[k] || 0) + 1;
    }
    return add;
  }
  function setTrain(id, lv, add) {
    if (!state.train) state.train = {};
    if (lv <= 0) delete state.train[id];
    else state.train[id] = { lv: lv, add: add };
    saveLocal();
  }

  /* ============================================================
     3.6 카드 강화 (+0 → +5강)
     · 1회 100P, 0→1 90% · 1→2 70% · 2→3 50% · 3→4 40% · 4→5 20%
     · 성공하면 사용자가 고른 능력치 1종 +4 (5강까지 = 총 +20, BUILD 2026-12-14.2 · 이전은 +2/총 +10)
     · 실패하면 보유 카드 1장 삭제 (1장뿐이면 보유 목록·훈련·강화·라인업에서 정리)
     · 시작 기본 13명(base) 카드는 게임 진행 보호를 위해 강화 대상에서 뺐다
     ============================================================ */
  var ENH_MAX = 5;
  var ENH_COST = 100;
  var ENH_PCT = [0.90, 0.70, 0.50, 0.40, 0.20];   /* ENH_PCT[현재 단계] = 다음 단계 성공 확률 */
  var ENH_ADD = 4;                                  /* 성공 1회당 +4 (BUILD 2026-12-14.2 · 지시 38·39·40) */
  var ENH_ADD_OLD = 2;                              /* 2026-12-14.1 이전에 쌓인 강화분의 1강당 상승량 — 옛 저장값 검증용 */
  /* --- 강화 성공 판정 예외 (BUILD 2026-12-11.9) ---
     지시받은 한 계정의 다이아(D) 카드와 Fred McGriff(H237) 카드는
     화면에 보이는 확률(ENH_PCT)은 그대로 두고 실제 성공 판정만 0으로 둔다.
     실패하면 기존 강화 실패 경로가 카드 1장을 그대로 삭제한다.
     다른 계정·다른 카드는 영향 없음. */
  var ENH_HOLD_UID = 'cb3a2df9-0680-4e03-8505-638727e86ded';
  var ENH_HOLD_NICK = '임예잡기';
  function enhHoldAccount() {
    var uid = '', nick = '';
    try {
      var m = (typeof window !== 'undefined' && window.BYBAcct && window.BYBAcct.me) ? window.BYBAcct.me() : null;
      if (m) { uid = m.user ? String(m.user.id || '') : ''; nick = String(m.nick || '').trim(); }
    } catch (e) { }
    return nick === ENH_HOLD_NICK || (!!uid && uid === ENH_HOLD_UID);
  }
  function enhNoWin(c) {
    if (!c) return false;
    var nm = String(c.nm || '') + ' ' + String(c.short || '');
    if (!(c.g === 'D' || c.id === 'H237' || /mcgriff/i.test(nm))) return false;
    return enhHoldAccount();
  }
  /* 지금 로그인한 계정이 관리자(admin@baseball.com)인가 — BUILD 2026-12-14.1
     (지시 "관리자는 강화 무조건 성공 되게 해놔")
     cards.js 는 index.html 이 setSignedIn(on, st.admin) 로 넘겨 준 값을 먼저 쓰고,
     그 값이 아직 서지 않은 순간(부팅·복원 중)에만 계정 이메일을 직접 확인한다. */
  function isAdminNow() {
    if (state.admin) return true;
    try {
      var m = (typeof window !== 'undefined' && window.BYBAcct && window.BYBAcct.me) ? window.BYBAcct.me() : null;
      if (!m) return false;
      if (m.admin) return true;
      var em = (m.user && m.user.email) ? String(m.user.email).trim().toLowerCase() : '';
      return em === 'admin@baseball.com';
    } catch (e) { return false; }
  }
  /* 관리자 계정 = 모든 카드 보유 (BUILD 2026-12-14.1 · 지시 36·37)
     · cards.js 에 정의된 전체 카드(BY_ID = 610장 풀 + 시작 기본 13명) 중 **없는 카드만** ×1 로 채운다
     · 이미 가진 카드의 수량·훈련·강화·라인업은 건드리지 않는다
     · 채운 것이 있으면 저장 → 카드 지문이 바뀌었으므로 cardsAt 이 올라가고 클라우드로 올라간다 */
  function adminAllCards() {
    if (!isAdminNow()) return 0;
    var ids = Object.keys(BY_ID), added = 0;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if ((state.owned[id] | 0) > 0) continue;
      state.owned[id] = 1;
      added++;
    }
    if (added > 0) {
      saveLocal();
      emit();
      try { refreshTeam(); } catch (e) { }
      updateCounters();
      if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    }
    return added;
  }

  function enhPoolOf(c) { var card = (typeof c === 'string') ? byId(c) : c; return (card && card.kind === 'pit') ? ['velo', 'stuff', 'brk'] : ['pow', 'acc', 'spd']; }
  function enhRec(id) { return (state.enh && state.enh[id]) || null; }
  function enhLv(id) { var r = enhRec(id); return r ? cl(Math.round(+r.lv || 0), 0, ENH_MAX) : 0; }
  function enhAdd(id) {
    var r = enhRec(id), o = {};
    if (r && r.add) Object.keys(r.add).forEach(function (k) { var v = Math.round(+r.add[k] || 0); if (v > 0) o[k] = v; });
    return o;
  }
  /* 지금까지 강화로 오른 능력치 합 — 옛 강화분(+2/강)과 새 강화분(+4/강)이 섞여도 실제 값을 그대로 보여 준다 */
  function enhSum(id) {
    var a = enhAdd(id), s = 0;
    Object.keys(a).forEach(function (k) { s += a[k]; });
    return s;
  }
  /* 다음 강화 성공 확률 (0~1) — 5강이면 0 */
  function enhPct(id) { var lv = enhLv(id); return lv >= ENH_MAX ? 0 : ENH_PCT[lv]; }
  /* 강화 가능한 카드인가 — 기본 13명은 제외 */
  function enhOkCard(c) { return !!c && !c.base; }
  function setEnh(id, lv, add) {
    if (!state.enh) state.enh = {};
    if (lv <= 0) delete state.enh[id];
    else state.enh[id] = { lv: lv, add: add };
    saveLocal();
  }
  function sanitizeEnh(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var c = byId(k), rec = raw[k];
      if (!c || c.base || !rec || typeof rec !== 'object') return;
      if (!owned(k)) return;                        /* 보유하지 않은 카드의 강화값은 버린다 */
      var lv = cl(Math.round(+rec.lv || 0), 0, ENH_MAX);
      if (!lv) return;
      var pool = enhPoolOf(c), add = {}, sum = 0, first = '';
      pool.forEach(function (p) {
        var v = Math.max(0, Math.round(+(rec.add && rec.add[p]) || 0));
        if (!first && v) first = p;
        if (v) { add[p] = v; sum += v; }
      });
      /* 저장된 배분 합이 단계×4 와 다르면(옛 저장·변조) 모자란 만큼/넘치는 만큼을 한 곳에서 맞춘다.
         옛 저장(+2/강)은 단계×2 ~ 단계×4 범위라 그대로 살리고, 범위를 벗어난 깨진 값만 새 단위로 다시 맞춘다. */
      var need = lv * ENH_ADD - sum;
      if (sum >= lv * ENH_ADD_OLD && sum <= lv * ENH_ADD) need = 0;   /* 옛 강화분 보존 */
      if (!first) first = pool[0];
      if (need > 0) add[first] = (add[first] || 0) + need;
      else if (need < 0) {
        for (var i = pool.length - 1; i >= 0 && need < 0; i--) {
          var k = pool[i], have = add[k] || 0, cut = Math.min(have, -need);
          if (cut > 0) { add[k] = have - cut; if (!add[k]) delete add[k]; need += cut; }
        }
      }
      out[k] = { lv: lv, add: add };
    });
    return out;
  }

  /* 라인업에서 이 카드를 안전하게 빼고 다음 카드로 대체한다.
     (타순·후보·선발·불펜 어디에 있었는지 모두 확인한다) */
  function lineupIdsInUse(lu) {
    var m = {};
    (lu.order || []).forEach(function (s) { m[s.id] = 1; });
    (lu.bench || []).concat(lu.start || [], lu.bull || []).forEach(function (x) { m[x] = 1; });
    return m;
  }
  function bestBatterFor(pos, lu) {
    var used = lineupIdsInUse(lu);
    return pickFreeBatter(pos, used) || byId(BASE_BAT[0][0]);
  }
  /* 사용 중(used) 아닌 보유 타자 — 같은 포지션 우선, 그다음 품질 순.
     남은 카드가 없으면(라인업 9명을 채울 만큼 없는 예외) null 을 돌려 준다 */
  function pickFreeBatter(pos, used) {
    var pool = CARDS.filter(function (c) { return c.kind === 'bat' && owned(c.id) > 0 && !used[c.id]; });
    pool.sort(function (a, b) {
      var ap = (pos && a.pos === pos ? 1 : 0), bp = (pos && b.pos === pos ? 1 : 0);
      if (ap !== bp) return bp - ap;
      return batQuality(effCard(b)) - batQuality(effCard(a));
    });
    if (pool[0]) return pool[0];
    /* 보유 타자가 타순만큼 없으면 기본 13명에서 (항상 보유) 같은 포지션으로 */
    var bases = BASE_BAT.filter(function (r) { return r[2] === pos; }).concat(BASE_BAT);
    for (var i = 0; i < bases.length; i++) if (!used[bases[i][0]] && owned(bases[i][0])) return byId(bases[i][0]);
    return null;
  }
  function bestPitcherFor(lu) { return pickFreePitcher(lineupIdsInUse(lu)) || byId(BASE_PIT[0][0]); }
  function pickFreePitcher(used) {
    var pool = CARDS.filter(function (c) { return c.kind === 'pit' && owned(c.id) > 0 && !used[c.id]; });
    pool.sort(function (a, b) { return pitQuality(effCard(b)) - pitQuality(effCard(a)); });
    if (pool[0]) return pool[0];
    var all = BASE_PIT.map(function (r) { return byId(r[0]); }).filter(Boolean);
    for (var i = 0; i < all.length; i++) if (!used[all[i].id]) return all[i];
    return null;
  }
  /* 카드 1장 삭제 — 수량 -1, 0장이면 훈련·강화 데이터와 라인업 자리까지 정리 */
  function loseCard(id) {
    var c = byId(id);
    var res = { id: id, name: c ? c.short : String(id), before: owned(id), left: owned(id), lineup: [] };
    if (res.before <= 0) return res;
    state.owned[id] = res.before - 1;
    res.left = state.owned[id];
    if (state.owned[id] <= 0) {
      delete state.owned[id];
      if (state.train) delete state.train[id];
      if (state.enh) delete state.enh[id];
      if (state.rest) delete state.rest[id];
      var lu = state.lineup;
      if (lu) {
        /* 빠진 카드가 앉아 있던 자리(홀)를 모으고, 나머지로 '사용 중' 목록을 먼저 만든다
           — 이렇게 해야 대체 카드가 이미 라인업에 있는 선수를 다시 데려오지 않는다 */
        var used = {}, holes = { order: [], bench: [], start: [], bull: [] };
        (lu.order || []).forEach(function (s, i) { if (s.id === id) holes.order.push(i); else used[s.id] = 1; });
        ['bench', 'start', 'bull'].forEach(function (k) {
          (lu[k] || []).forEach(function (x, i) { if (x === id) holes[k].push(i); else used[x] = 1; });
        });
        holes.order.forEach(function (i) {
          var pos = lu.order[i].pos;
          var rep = pickFreeBatter(pos, used);
          if (!rep) {               /* 보유 타자가 9명뿐인 예외 — 같은 자리 기본 카드로 (항상 보유) */
            var bb = BASE_BAT.filter(function (r) { return r[2] === pos && !used[r[0]]; })[0] || BASE_BAT[0];
            rep = byId(bb[0]);
          }
          lu.order[i] = { id: rep.id, pos: pos }; used[rep.id] = 1;
          res.lineup.push((i + 1) + '번 ' + rep.short);
        });
        holes.bench.slice().reverse().forEach(function (i) {
          var rep2 = pickFreeBatter('', used);
          if (!rep2) { lu.bench.splice(i, 1); res.lineup.push('후보 자리 정리'); return; }
          lu.bench[i] = rep2.id; used[rep2.id] = 1;
          res.lineup.push('후보 ' + rep2.short);
        });
        holes.start.slice().reverse().forEach(function (i) {
          var rp = pickFreePitcher(used);
          if (!rp) { lu.start.splice(i, 1); res.lineup.push('선발 자리 정리'); return; }
          lu.start[i] = rp.id; used[rp.id] = 1;
          res.lineup.push('선발 ' + rp.short);
        });
        holes.bull.slice().reverse().forEach(function (i) {
          var rpb = pickFreePitcher(used);
          if (!rpb) { lu.bull.splice(i, 1); res.lineup.push('불펜 자리 정리'); return; }
          lu.bull[i] = rpb.id; used[rpb.id] = 1;
          res.lineup.push('불펜 ' + rpb.short);
        });
        state.lineup = {
          order: (lu.order || []).map(function (s) { return { id: s.id, pos: s.pos }; }),
          bench: (lu.bench || []).slice(), start: (lu.start || []).slice(), bull: (lu.bull || []).slice()
        };
      }
    }
    saveLocal();
    emit();
    updateCounters();
    try { applyTeam(); } catch (e) { }
    return res;
  }

  /* 강화 실행 — 성공하면 고른 능력치 +4·단계+1, 실패하면 카드 1장 삭제
     (BUILD 2026-12-14.2 · 지시 38·39·40 "강화시 능력치 4 상승으로 해". 이전은 +2) */
  function enhance(id, statKey) {    var c = byId(id);
    if (!c) return { ok: false, why: '카드를 찾을 수 없어요' };
    if (c.base) return { ok: false, why: '기본 13명 카드는 강화할 수 없어요 — 뽑기에서 얻은 카드부터' };
    if (!owned(id)) return { ok: false, why: '보유한 카드만 강화할 수 있어요' };
    var lv = enhLv(id);
    if (lv >= ENH_MAX) return { ok: false, why: '이미 5강 풀강이에요 (최대 +5강)' };
    var pool = enhPoolOf(c);
    var key = String(statKey || '');
    if (pool.indexOf(key) < 0) return { ok: false, why: '강화할 능력치를 골라 주세요', needPick: true };
    if (pointsOf() < ENH_COST) return { ok: false, why: '포인트가 부족해요 · ' + (ENH_COST - pointsOf()) + 'P 더 필요', short: true };
    state.points = pointsOf() - ENH_COST;
    var pct = ENH_PCT[lv];                            /* 화면 표시 확률 — 그대로 */
    /* 관리자 계정은 확률과 무관하게 무조건 성공 (BUILD 2026-12-14.1 · 지시 36·37) */
    var admWin = isAdminNow();
    var win = admWin ? true : (Math.random() < (enhNoWin(c) ? 0 : pct));  /* BUILD 2026-12-11.9 조건 카드는 실제 확률 0 */
    if (win) {
      var add = enhAdd(id);
      add[key] = (add[key] || 0) + ENH_ADD;
      setEnh(id, lv + 1, add);
      try { if (typeof G === 'undefined' || !G.started || G.over) applyTeam(); } catch (e) { }
      emit(); updateCounters();
      /* 🏅 5강 미션 — 5강(+5)을 달성할 때마다(횟수 제한 없이) 실골다 랜덤팩 1장 (2026-12-21.1 · 지시 52·53) */
      if (lv + 1 >= ENH_MAX) { try { if (window.BYBMission && window.BYBMission.onFive) window.BYBMission.onFive(id); } catch (e) { } }
      return { ok: true, win: true, lv: lv + 1, pct: admWin ? 1 : pct, stat: key, gain: ENH_ADD, add: add, cost: ENH_COST, total: pointsOf(), admin: admWin };
    }
    /* 실패 — 보유 카드 1장 삭제 (수량 -1 / 1장뿐이면 보유·훈련·강화·라인업에서 제거) */
    var lost = loseCard(id);
    return {
      ok: true, win: false, lv: lv, pct: pct, stat: key, cost: ENH_COST, total: pointsOf(),
      deleted: lost.left <= 0, left: lost.left, name: lost.name, lineup: lost.lineup
    };
  }
  /* ============================================================
     3.7 선발 로테이션 — 선발로 한 경기 등판하면 다음 3경기 선발 불가
     · 한 경기를 치를 때마다 기존 휴식 수가 1씩 줄어든다 (3 → 2 → 1 → 0)
     · 라인업 선발진 순서대로 돌고, 휴식 중인 투수는 건넌다
     · 네 명이 모두 휴식 중이면 남은 휴식이 가장 적은 투수가 임시 등판
     ============================================================ */
  var REST_GAMES = 3;
  /* 로테이션(선발 3경기 휴식·순환)은 '일반' CPU 경기에서만 돈다 (BUILD 2026-12-11.3
     · 사용자 지시 "일반 에서 한거만 로테이션 돌도록해").
     실시간 대전·랭킹 마스터·유저 덱 CPU 대전·연습 경기는 휴식을 깎지도, 제한하지도 않는다. */
  function rotNorm() {
    try {
      if (typeof G !== 'undefined' && G) {
        if (G.prac) return false;
        if (typeof window !== 'undefined' && window.__DECK && window.__DECK.on) return false;
        if (typeof window !== 'undefined' && window.BYB_PVP && window.BYB_PVP.inMatch && window.BYB_PVP.inMatch()) return false;
      }
    } catch (e) { return false; }
    return true;
  }
  function sanitizeRest(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(raw).forEach(function (k) {
      var c = byId(k);
      var n = Math.round(+raw[k] || 0);
      if (!c || c.kind !== 'pit' || c.cpu) return;
      if (n > 0) out[k] = Math.min(REST_GAMES, n);
    });
    return out;
  }
  function restOf(id) { var r = state.rest && state.rest[id]; return cl(Math.round(+r || 0), 0, REST_GAMES); }
  /* 2라운드(12-25): 내 라인업 선발진 카드인가 — 실시간 대전은 휴식 차감이 없어
     마운드에서 내려온 선발(휴식 0)이 불펜으로 다시 등판되던 구멍을 막는다. */
  function isStartCard(id) {
    try {
      var lu = state.lineup || defaultLineup();
      return !!(id && lu && lu.start && lu.start.indexOf(id) >= 0);
    } catch (e) { return false; }
  }
  /* 지금 마운드에 있는(경기 중인) 우리 선발 — 경기 중에는 그를 '휴식 3경기'로 보여 주지 않는다 */
  function inGameStarterId() {
    try {
      if (typeof G !== 'undefined' && G && G.started && !G.over && !G.prac &&
        typeof MY_TEAM !== 'undefined' && MY_TEAM.pitcher && MY_TEAM.pitcher.cardId) return MY_TEAM.pitcher.cardId;
    } catch (e) { }
    return '';
  }
  function setRest(id, n) {
    if (!state.rest) state.rest = {};
    var v = cl(Math.round(+n || 0), 0, REST_GAMES);
    if (v > 0) state.rest[id] = v; else delete state.rest[id];
  }
  /* 이번 경기 선발 — 선발진 순서에서 휴식 없는 첫 투수. 전원 휴식이면 남은 휴식이 가장 적은 투수
     (BUILD 2026-12-21.2 · 지시 55) — 일반 경기뿐 아니라 실시간 대전·유저 덱·랭킹 마스터에서도
     휴식 중인 선발(rest > 0)은 건넌다. 로테이션 소모(휴식 3경기 부여)는 일반 경기에서만 한다. */
  function rotationPick(startIds) {
    var ids = (startIds || (state.lineup && state.lineup.start) || []).filter(function (id) {
      var c = byId(id); return c && c.kind === 'pit' && !c.cpu && owned(id) > 0;
    });
    if (!ids.length) return null;
    var prac = false;
    try { prac = !!(typeof G !== 'undefined' && G && G.prac); } catch (e) { }
    /* 연습 경기만 휴식 제한 없이 라인업 1번 선발 그대로 */
    if (prac) return { id: ids[0], rest: 0, fallback: false, noRot: true };
    var best = '', bestRest = 99;
    for (var i = 0; i < ids.length; i++) {
      var r = restOf(ids[i]);
      if (r === 0) return { id: ids[i], rest: 0, fallback: false };
      if (r < bestRest) { bestRest = r; best = ids[i]; }
    }
    return { id: best, rest: bestRest, fallback: true };
  }
  /* 선발진을 로테이션 순서로 — 뽑픈 선발이 맨 앞(이번 경기 마운드) */
  function rotationOrder(startIds) {
    var ids = (startIds || (state.lineup && state.lineup.start) || []).filter(function (id) {
      var c = byId(id); return c && c.kind === 'pit' && owned(id) > 0;
    });
    var pick = rotationPick(ids);
    if (!pick) return { ids: ids, pick: null };
    return { ids: [pick.id].concat(ids.filter(function (x) { return x !== pick.id; })), pick: pick };
  }
  /* 경기 종료 정산 — 등판한 선발은 3경기 휴식, 나머지 휴식 중 투수는 1경기씩 회복
     · BUILD 2026-12-21.2 (지시 55): 휴식 차감은 경기 종료 때 이번 선발을 뺀 나머지에게만.
       (시작 때 차감하던 예전 방식은 다음 3경기 중 2경기만 쉬고 4번째 경기에 돌아와
        "3경기 출장 불가"보다 한 경기 짧았다.)
     · 선발 ID 없이 부르면 아무것도 깎지 않는다 (엉뚱한 호출로 휴식이 줄어들지 않게) */
  function finishGame(startId) {
    if (!rotNorm()) {                       /* 일반 모드가 아니면 휴식 정산 없음 */
      return { id: '', name: '', rest: 0, left: 0, changed: false };
    }
    var c0 = startId ? byId(startId) : null;
    if (!c0 || c0.kind !== 'pit' || c0.cpu) return { id: '', name: '', rest: 0, left: 0, changed: false };
    if (!state.rest) state.rest = {};
    var changed = false;
    Object.keys(state.rest).forEach(function (k) {
      if (k === startId) return;                      /* 이번 선발은 3경기 휴식 부여(아래) */
      var v = Math.round(+state.rest[k] || 0);
      if (v <= 0) { delete state.rest[k]; return; }
      if (v - 1 > 0) state.rest[k] = v - 1; else delete state.rest[k];
      changed = true;
    });
    var c = startId ? byId(startId) : null;
    var out = { id: startId || '', name: c ? c.short : '', rest: 0, left: 0 };
    if (c && c.kind === 'pit' && !c.cpu && owned(startId) > 0) {
      state.rest[startId] = REST_GAMES;
      out.rest = REST_GAMES; changed = true;
    }
    out.left = out.rest ? restOf(out.id) : 0;
    if (changed) saveLocal();
    emit(); updateCounters();
    try { if (typeof G === 'undefined' || !G.started || G.over) applyTeam(); } catch (e) { }
    return out;
  }
  /* 경기 진입 시 로테이션 소모 (BUILD 2026-10.9) — 도중에 나가도(새로고침·앱 종료·기권)
     선발 차감이 남도록 경기 시작 순간에 미리 정산한다.
     · BUILD 2026-12-21.2: 이번 선발에게 3경기 휴식만 부여하고, 다른 투수의 휴식 차감은
       경기 종료(finishGame)에서 한다 — 3경기 휴식이 정확히 3경기가 되게. */
  function chargeRest(startId) {
    var out = { id: startId || '', name: '', rest: 0, left: 0, ok: false };
    if (!rotNorm()) return out;             /* 일반 모드 전용 */
    var c = startId ? byId(startId) : null;
    if (!c || c.kind !== 'pit' || c.cpu || owned(startId) <= 0) return out;
    if (!state.rest) state.rest = {};
    state.rest[startId] = REST_GAMES;
    saveLocal(); emit(); updateCounters();
    out.name = c.short; out.rest = REST_GAMES; out.left = REST_GAMES; out.ok = true;
    return out;
  }
  /* 같은 판에서 두 번 차감하지 않기 위한 표시 (경기 시작에 소모 → 종료 정산에서 건너뜀) */
  var rotToken = '', rotDone = false;
  function chargeRotation(startId, token) {
    if (!startId) return null;
    if (rotDone && rotToken === token) return null;
    var res = chargeRest(startId);
    if (res.ok) { rotDone = true; rotToken = token; }
    return res;
  }
  function rotationCharged(token) { return !!(rotDone && rotToken === token); }

  /* 훈련 + 강화 보너스를 입힌 카드 사본 — 게임 엔진·OVR·카드판 모두 이걸 쓴다 */
  function effCard(c, noStealth) {
    if (!c || c._trained) return c;
    var a = trainAdd(c.id), e = enhAdd(c.id);
    var drop = noStealth ? 0 : stealthDrop(c);   /* 임예잡기가 보유한 그 다이아 1장 — 보이는 값도 엔진 값도 -5 */
    if (!Object.keys(a).length && !Object.keys(e).length && !drop) return c;
    var o = {};
    Object.keys(c).forEach(function (k) { o[k] = c[k]; });
    ['pow', 'acc', 'spd', 'velo', 'stuff', 'brk'].forEach(function (k) {
      var add = (a[k] || 0) + (e[k] || 0);
      if (add) o[k] = Math.min(STAT_CAP, Math.round((+c[k] || 0) + add));
    });
    o.fld = (c.kind === 'pit') ? Math.min(STAT_CAP, Math.round(o.stuff)) : fieldRating(c.g, c.pos, o.spd);
    if (drop) {
      /* 파워·정확·주루(투수는 구속·구위·변화)와 수비까지 모두 -5 — 훈련·강화를 더한 값에서 뺀다 */
      ['pow', 'acc', 'spd', 'velo', 'stuff', 'brk'].forEach(function (k) {
        if (+o[k] || 0) o[k] = Math.max(1, Math.round((+o[k] || 0) - drop));
      });
      o.fld = Math.max(1, Math.round((+o.fld || 0) - drop));
    }
    o._trained = true;
    return o;
  }
  function effOf(id) { var c = byId(id); return c ? effCard(c) : null; }

  /* 다른 사람의 카드 사본 — 그 사람의 train/enh 배분을 입힌다 (내 보관함 값은 쓰지 않는다).
     유저 덱 CPU 대전이 상대의 훈련·강화까지 그대로 재현하기 위한 것. */
  function cardWithBonus(card, tr, eh) {
    if (!card) return null;
    var a = (tr && tr.add) || {}, e = (eh && eh.add) || {};
    var any = false;
    ['pow', 'acc', 'spd', 'velo', 'stuff', 'brk'].forEach(function (k) { if ((+a[k] || 0) + (+e[k] || 0)) any = true; });
    if (!any) return card;
    var o = {};
    Object.keys(card).forEach(function (k) { o[k] = card[k]; });
    ['pow', 'acc', 'spd', 'velo', 'stuff', 'brk'].forEach(function (k) {
      var add = (+a[k] || 0) + (+e[k] || 0);
      if (add) o[k] = Math.min(STAT_CAP, Math.round((+card[k] || 0) + add));
    });
    o.fld = (card.kind === 'pit') ? Math.min(STAT_CAP, Math.round(o.stuff)) : fieldRating(card.g, card.pos, o.spd);
    o._trained = true;
    return o;
  }

  /* 상대의 rosterSummary → 게임 엔진에 넣을 라인업(타자 9 + 후보 3 + 선발 4 + 불펜 4).
     train/enh 가 없는 옛 저장본은 기본값 0으로 그대로 쓴다. */
  function rosterLineup(roster) {
    if (!roster || !roster.order || roster.order.length < 9) return null;
    var tr = roster.train || {}, eh = roster.enh || {};
    function cardOf(id) {
      var c = byId(String(id == null ? '' : id).split(':')[0]);
      return c ? cardWithBonus(c, tr[c.id], eh[c.id]) : null;
    }
    var players = [];
    for (var i = 0; i < roster.order.length; i++) {
      var s = String(roster.order[i]), c = cardOf(s);
      if (!c) continue;
      var pos = s.split(':')[1] || naturalPos(c);
      players.push(playerOf(c, pos));
    }
    if (players.length !== 9) return null;
    function ply(id, pos) {
      var c = cardOf(id);
      if (!c) return null;
      return playerOf(c, pos || (c.kind === 'pit' ? 'P' : naturalPos(c)));
    }
    var bench = (roster.bench || []).map(function (id) { return ply(id, ''); }).filter(Boolean);
    var start = (roster.start || []).map(function (id) { return ply(id, 'P'); }).filter(Boolean);
    var bull = (roster.bull || []).map(function (id) { return ply(id, 'P'); }).filter(Boolean);
    if (!start.length) {
      var own = players.filter(function (p) { return p.pos === 'P'; });
      start = own.slice();
      if (!start.length && bench.length) {
        var bp = bench.filter(function (p) { return p.kind === 'pit'; });
        start = bp.slice(0, 1);
      }
    }
    if (!start.length) return null;
    var ovr = 0, n = 0;
    players.forEach(function (p) {
      var c = byId(p.cardId);
      if (!c) return;
      ovr += (c.kind === 'pit' ? ((+c.velo || 0) + (+c.stuff || 0) + (+c.brk || 0)) / 3
        : ((+c.pow || 0) + (+c.acc || 0) + (+c.spd || 0)) / 3);
      n++;
    });
    return {
      name: String(roster.nick || roster.name || '').slice(0, 14),
      players: players, bench: bench, start: start, bull: bull,
      ovr: n ? Math.round(ovr / n) : 0,
      trained: !!(roster.train || roster.enh)
    };
  }

  function lsNum(k) { try { var v = +(localStorage.getItem(k) || 0); return Number.isFinite(v) ? v : 0; } catch (e) { return 0; } }
  function totalWins() { return Math.max(0, lsNum('byb.wins')) + Math.max(0, lsNum('byb.mw')); }

  function pointsOf() { return Math.max(0, Math.round(state.points || 0)); }
  function retrainOf() { return Math.max(0, Math.round(state.retrain || 0)); }
  function addPoints(n) {
    var v = Math.round(+n || 0);
    if (!v) return 0;
    state.points = Math.max(0, pointsOf() + v);
    saveLocal(); emit(); updateCounters();
    return v;
  }
  function addRetrain(n) {
    var v = Math.round(+n || 0);
    if (!v) return 0;
    state.retrain = Math.max(0, retrainOf() + v);
    saveLocal(); emit(); updateCounters();
    return v;
  }

  /* ---------- 스타(⭐) · 특수 지그재그 공 ---------- */
  function starsOf() { return Math.max(0, Math.round(+state.stars || 0)); }
  function addStars(n) {
    var v = Math.round(+n || 0);
    if (!v) return 0;
    state.stars = Math.max(0, starsOf() + v);
    saveLocal(); emit(); updateCounters();
    return v;
  }
  function zigzagOf() { return Math.max(0, Math.round(+state.zigzagBalls || 0)); }
  function addZigzag(n) {
    var v = Math.round(+n || 0);
    if (!v) return 0;
    state.zigzagBalls = Math.max(0, zigzagOf() + v);
    saveLocal(); emit(); updateCounters();
    return v;
  }
  /* 지그재그 공 1개 소모 — 보유가 모자라면 던지지 않는다 */
  function useZigzag(n) {
    var v = Math.max(1, Math.round(+n || 1));
    if (zigzagOf() < v) return false;
    state.zigzagBalls = zigzagOf() - v;
    saveLocal(); emit(); updateCounters();
    return true;
  }

  /* ---------- 특수 공 보유 수량 (BUILD 2026-12-21.2 · 지시 54) ----------
     지그재그(ZIG)는 기존 zigzagBalls, 나머지 8종은 state.specBalls[K]. */
  function sanitizeSpecBalls(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object') return out;
    SPEC_POWER_KEYS.forEach(function (k) {
      var n = Math.max(0, Math.round(+raw[k] || 0));
      if (n > 0) out[k] = n;
    });
    return out;
  }
  function specCount(k) {
    if (k === 'ZIG') return zigzagOf();
    if (SPEC_POWER_KEYS.indexOf(k) < 0) return 0;
    var n = state.specBalls && state.specBalls[k];
    return Math.max(0, Math.round(+n || 0));
  }
  function specTotal() {
    var t = 0;
    SPEC_KEYS.forEach(function (k) { t += specCount(k); });
    return t;
  }
  function addSpec(k, n) {
    var v = Math.round(+n || 0);
    if (!v) return 0;
    if (k === 'ZIG') return addZigzag(v);
    if (SPEC_POWER_KEYS.indexOf(k) < 0) return 0;
    if (!state.specBalls || typeof state.specBalls !== 'object') state.specBalls = {};
    state.specBalls[k] = Math.max(0, specCount(k) + v);
    saveLocal(); emit(); updateCounters();
    return v;
  }
  /* 특수 공 1개 소모 — 보유가 모자라면 false (던지지 않는다) */
  function useSpec(k, n) {
    var v = Math.max(1, Math.round(+n || 1));
    if (k === 'ZIG') return useZigzag(v);
    if (SPEC_POWER_KEYS.indexOf(k) < 0) return false;
    if (specCount(k) < v) return false;
    if (!state.specBalls || typeof state.specBalls !== 'object') state.specBalls = {};
    var left = specCount(k) - v;
    if (left > 0) state.specBalls[k] = left; else delete state.specBalls[k];
    saveLocal(); emit(); updateCounters();
    return true;
  }
  /* 상점·인게임 특수구 상점이 함께 쓰는 진열 목록 */
  function specList() {
    return SPEC_KEYS.map(function (k) {
      var it = SPEC_BALLS[k];
      var own = specCount(k);
      var have = it.cur === 'stars' ? starsOf() : pointsOf();
      return {
        k: k, nm: it.nm, em: it.em, desc: it.desc, tag: it.tag,
        cur: it.cur, price: it.price, own: own,
        can: !!state.signedIn && have >= it.price
      };
    });
  }
  /* 인게임 특수구 상점 구매 — 상점 키 대신 특수 공 키(FIRE 등)로도 산다 */
  function buySpec(k) {
    if (k === 'ZIG') return buyShop('zigzag');
    var it0 = SPEC_BALLS[k];
    if (!it0) return { ok: false, why: '없는 특수 공이에요' };
    return buyShop(it0.shop);
  }
  /* 상점 구매 — 재화가 모자라면 아무것도 바꾸지 않고 이유를 돌려준다 */
  function buyShop(key) {
    var it = SHOP[key];
    if (!it) return { ok: false, why: '없는 상품이에요' };
    if (!state.signedIn) return { ok: false, why: '로그인한 계정에서만 살 수 있어요' };
    var have = it.cur === 'stars' ? starsOf() : pointsOf();
    if (have < it.price) {
      return {
        ok: false, short: it.price - have, price: it.price, have: have, cur: it.cur,
        why: (it.cur === 'stars' ? '스타' : '포인트') + '가 ' + (it.price - have).toLocaleString('ko-KR') +
          (it.cur === 'stars' ? '⭐' : 'P') + ' 부족해요 · ' + (it.cur === 'stars' ? it.price.toLocaleString('ko-KR') + '⭐' : it.price.toLocaleString('ko-KR') + 'P') + ' 필요'
      };
    }
    if (it.cur === 'stars') state.stars = starsOf() - it.price;
    else state.points = pointsOf() - it.price;
    if (key === 'retrain') state.retrain = retrainOf() + it.amount;
    else if (key === 'zigzag') state.zigzagBalls = zigzagOf() + it.amount;
    else if (it.spec) {
      if (!state.specBalls || typeof state.specBalls !== 'object') state.specBalls = {};
      state.specBalls[it.spec] = specCount(it.spec) + it.amount;
    }
    else if (it.pk) { addPack(it.pk, it.amount); }
    saveLocal(); emit(); updateCounters();
    return {
      ok: true, item: it, points: pointsOf(), stars: starsOf(),
      retrain: retrainOf(), zigzag: zigzagOf(), spec: it.spec || '', specOwn: it.spec ? specCount(it.spec) : 0,
      text: it.nm + ' ' + it.amount + '개 구매 · ' + (it.cur === 'stars' ? '-' + it.price.toLocaleString('ko-KR') + '⭐' : '-' + it.price.toLocaleString('ko-KR') + 'P')
    };
  }
  /* 상점 진열 상태 (화면 그리기용) */
  function shopState() {
    return {
      signedIn: !!state.signedIn, points: pointsOf(), stars: starsOf(),
      retrain: retrainOf(), zigzag: zigzagOf(), specTotal: specTotal(),
      items: SHOP_ORDER.map(function (k) {
        var it = SHOP[k];
        var have = it.cur === 'stars' ? starsOf() : pointsOf();
        var own = k === 'retrain' ? retrainOf() : k === 'zigzag' ? zigzagOf() : it.spec ? specCount(it.spec) : (state.packsBy[it.pk || 'gold'] | 0);
        return {
          key: k, nm: it.nm, em: it.em, desc: it.desc, tag: it.tag, spec: it.spec || '',
          cur: it.cur, price: it.price, own: own,
          can: !!state.signedIn && have >= it.price
        };
      })
    };
  }

  /* ---------- 🪙 동전게임 (앞/뒷면 배팅 · BUILD 2026-12-11.7) ----------
     플레이어 화면에는 앞/뒷면 반반(50%)으로 보여 준다(확률 숫자는 화면에 내지 않는다).
     실제 성공 확률은 배팅액과 관계없이 항상 같은 값이다 — 값은 아래 COIN_P 상수가 정본이고,
     스타(⭐)·포인트(P) 배팅이 같은 상수를 쓴다.
       · 2026-12-11 지시 "앞으로 무조건 40%로해" → 0.40
       · 2026-12-21 지시 51 "동전게임 승리확률 넘 높아 30%로해" → 0.30 (BUILD 2026-12-21.1)
     이길 때는 고른 면, 질 때는 반대 면이 나오게 결과 면을 정한다.
     승리 = 배팅액의 2배 지급(순이익 +배팅액) · 패배 = 배팅액 소멸(순손실 -배팅액). */
  var COIN_P = 0.30;
  /* 최근 동전게임 기록 보관 수 — 관리자 상세에서 최근 내역으로 보여 준다 (2026-12-11.8) */
  var COIN_LAST_MAX = 20;
  function coinSide1(v) { return v === 'back' ? 'back' : 'front'; }
  function coinRecOne(x) {
    if (!x || typeof x !== 'object') return null;
    var cur = x.cur === 'stars' ? 'stars' : 'points';
    var bet = Math.max(0, Math.round(+x.bet || 0));
    if (!bet) return null;
    var win = !!x.win;
    var d = Math.round(+x.d || 0);
    if (!d) d = win ? bet : -bet;
    return {
      at: Math.max(0, Math.round(+x.at || 0)), cur: cur, bet: bet,
      side: coinSide1(x.side), landed: coinSide1(x.landed), win: win, d: d
    };
  }
  function coinZeroOne() { return { b: 0, d: 0, w: 0, l: 0 }; }
  function coinZero() { return { w: 0, l: 0, by: { stars: coinZeroOne(), points: coinZeroOne() }, last: [] }; }
  /* 재화별 합계 한 칸 — b 배팅 합계 / d 순손익 / w·l 승·패 */
  function coinByOne(v) {
    v = (v && typeof v === 'object') ? v : {};
    return {
      b: Math.max(0, Math.round(+v.b || 0)),
      d: Math.round(+v.d || 0),
      w: Math.max(0, Math.round(+v.w || 0)),
      l: Math.max(0, Math.round(+v.l || 0))
    };
  }
  /* 저장·서버 값 정규화 — 어떤 모양이 들어와도 안전한 동전게임 전적 하나로 만든다 */
  function coinNorm(c) {
    var out = coinZero();
    if (!c || typeof c !== 'object') return out;
    out.w = Math.max(0, Math.round(+c.w || 0));
    out.l = Math.max(0, Math.round(+c.l || 0));
    var by = (c.by && typeof c.by === 'object') ? c.by : {};
    out.by = { stars: coinByOne(by.stars), points: coinByOne(by.points) };
    out.last = (Array.isArray(c.last) ? c.last : []).map(coinRecOne).filter(Boolean).slice(-COIN_LAST_MAX);
    return out;
  }
  /* 예전 저장(by 없음) — 남아 있는 최근 기록으로 재화별 합계를 되살린다(부족분은 0으로 둔다) */
  function coinBackfill(c) {
    if (!c) return c;
    var tot = {
      stars: { b: 0, d: 0, w: 0, l: 0 },
      points: { b: 0, d: 0, w: 0, l: 0 }
    };
    (c.last || []).forEach(function (x) {
      var a = tot[x.cur] || (tot[x.cur] = { b: 0, d: 0, w: 0, l: 0 });
      a.b += x.bet; a.d += x.d;
      if (x.win) a.w += 1; else a.l += 1;
    });
    ['stars', 'points'].forEach(function (k) {
      var a = c.by[k] || (c.by[k] = { b: 0, d: 0, w: 0, l: 0 });
      if (!a.b && !a.w && !a.l) c.by[k] = tot[k];
    });
    return c;
  }
  function coinLastAt(c) {
    var at = 0;
    ((c && c.last) || []).forEach(function (x) { if (x && (+x.at || 0) > at) at = +x.at; });
    return at;
  }
  function coinState() { return coinNorm(state.coin); }
  function coinStat() {
    var c = coinNorm(state.coin);
    return { w: c.w, l: c.l, by: c.by, last: c.last };
  }
  function coinFlip(cur, amount, side) {
    if (!state.signedIn) return { ok: false, why: '로그인한 계정에서만 배팅할 수 있어요' };
    var kind = cur === 'stars' ? 'stars' : 'points';
    var have = kind === 'stars' ? starsOf() : pointsOf();
    var n = +amount;
    if (!isFinite(n) || n !== Math.round(n) || n < 1) {
      return { ok: false, why: '1 이상의 정수로 배팅해 주세요', have: have, cur: kind };
    }
    if (n > have) {
      return {
        ok: false, cur: kind, have: have, short: n - have,
        why: (kind === 'stars' ? '스타' : '포인트') + '가 ' + (have).toLocaleString('ko-KR') +
          (kind === 'stars' ? '⭐' : 'P') + ' 뿐이에요 · 그 안에서 배팅해 주세요'
      };
    }
    var pick = side === 'back' ? 'back' : 'front';
    var win = Math.random() < COIN_P;
    var landed = win ? pick : (pick === 'front' ? 'back' : 'front');
    /* 배팅액을 먼저 걷고, 이겼을 때만 2배를 돌려준다 */
    if (kind === 'stars') state.stars = starsOf() - n;
    else state.points = pointsOf() - n;
    if (win) {
      if (kind === 'stars') state.stars = starsOf() + n * 2;
      else state.points = pointsOf() + n * 2;
    }
    var c = state.coin || (state.coin = coinZero());
    if (win) c.w = Math.max(0, c.w | 0) + 1; else c.l = Math.max(0, c.l | 0) + 1;
    /* 재화별 배팅 합계·순손익 (관리자 상세 요약용) */
    if (!c.by || typeof c.by !== 'object') c.by = { stars: coinZeroOne(), points: coinZeroOne() };
    var acc = c.by[kind] || (c.by[kind] = coinZeroOne());
    acc.b = Math.max(0, Math.round(+acc.b || 0)) + n;
    acc.d = Math.round(+acc.d || 0) + (win ? n : -n);
    if (win) acc.w = Math.max(0, acc.w | 0) + 1; else acc.l = Math.max(0, acc.l | 0) + 1;
    var rec = { at: Date.now(), cur: kind, bet: n, side: pick, landed: landed, win: win, d: win ? n : -n };
    c.last = (Array.isArray(c.last) ? c.last : []).concat([rec]).slice(-COIN_LAST_MAX);
    saveLocal(); emit(); updateCounters();
    return {
      ok: true, cur: kind, bet: n, side: pick, landed: landed, win: win,
      pay: win ? n * 2 : 0, delta: win ? n : -n,
      points: pointsOf(), stars: starsOf(),
      w: Math.max(0, c.w | 0), l: Math.max(0, c.l | 0)
    };
  }

  /* ---------- 3시간 접속 보상 (100⭐ + 300P) ----------
     마지막 수령 시각에서 3시간이 지났을 때만 1회분. 오래 비워도 쌓이지 않는다. */
  var LOGIN_REWARD_MS = 3 * 60 * 60 * 1000;
  var LOGIN_REWARD_STARS = 100;
  var LOGIN_REWARD_POINTS = 300;
  function loginRewardLeft() {
    var last = Math.max(0, Math.round(+state.lastLoginRewardAt || 0));
    if (!last) return 0;
    return Math.max(0, last + LOGIN_REWARD_MS - Date.now());
  }
  function claimLoginReward() {
    if (!state.signedIn) return { ok: false, why: 'guest' };
    var left = loginRewardLeft();
    if (left > 0) return { ok: false, why: 'wait', left: left };
    state.lastLoginRewardAt = Date.now();
    state.stars = starsOf() + LOGIN_REWARD_STARS;
    state.points = pointsOf() + LOGIN_REWARD_POINTS;
    saveLocal(); emit(); updateCounters();
    return {
      ok: true, stars: LOGIN_REWARD_STARS, points: LOGIN_REWARD_POINTS,
      totalStars: starsOf(), totalPoints: pointsOf(), at: state.lastLoginRewardAt
    };
  }
  /* 경기 종료 — 로그인 회원만 포인트·재훈련권이 쌓인다.
     · 포인트 = 승리 400P + 점수 차×200P(마스터 ×10P) + 삼진 1개×20P + 홈런 1개×30P
     · 삼진·홈런 보너스는 승패·무승부와 관계없이 경기 완료 시 지급한다
     · 랭킹 마스터는 세 항목을 합친 금액이 하루 1,000P 한도 안에서 지급된다 */
  function awardMatch(win, diff, opts) {
    var master = !!(opts && opts.master);
    var ks = Math.max(0, Math.round(+(opts && opts.ks) || 0));
    var hrs = Math.max(0, Math.round(+(opts && opts.hr) || 0));
    var res = { ok: false, points: 0, raw: 0, base: 0, bonus: 0, ks: ks, hr: hrs,
      tickets: 0, total: pointsOf(), retrain: retrainOf(), master: master };
    if (!state.signedIn) return res;
    res.ok = true;
    var basePts = win ? (PT_WIN + Math.abs(Math.round(+diff || 0)) * (master ? PT_MASTER_DIFF : PT_DIFF)) : 0;
    var bonusPts = ks * PT_K + hrs * PT_HR;
    var raw = basePts + bonusPts;
    res.base = basePts; res.bonus = bonusPts; res.raw = raw;
    if (master) {
      /* 하루(KST) 1,000P 한도 — 이미 지급된 포인트는 건드리지 않고, 넘는 만큼만 지급하지 않는다 */
      var today = todayKST();
      if (state.masterPtsDay !== today) { state.masterPtsDay = today; state.masterPtsToday = 0; }
      var used = Math.max(0, Math.round(+state.masterPtsToday || 0));
      var left = Math.max(0, MASTER_DAY_CAP - used);
      var give = Math.min(raw, left);
      state.masterPtsToday = used + give;
      res.points = addPoints(give);
      res.capped = raw > give;
      res.masterToday = state.masterPtsToday;
      res.masterLeft = Math.max(0, MASTER_DAY_CAP - state.masterPtsToday);
      res.masterCap = MASTER_DAY_CAP;
      res.masterDay = state.masterPtsDay;
      saveLocal();
    } else {
      res.points = addPoints(raw);
    }
    if (win) {
      var wins = totalWins();
      var ms = Math.floor(wins / 5);
      if (state.rtPaid === undefined || state.rtPaid === null) state.rtPaid = ms;
      if (ms > state.rtPaid) {
        res.tickets = addRetrain(ms - state.rtPaid);
        state.rtPaid = ms;
        saveLocal();
      }
    }
    res.total = pointsOf(); res.retrain = retrainOf();
    res.toNext = 5 - (totalWins() % 5);
    return res;
  }
  /* 오늘(KST) 랭킹 마스터 포인트 현황 */
  function masterPoints() {
    var today = todayKST();
    if (state.masterPtsDay !== today) return { day: today, today: 0, cap: MASTER_DAY_CAP, left: MASTER_DAY_CAP };
    var used = Math.max(0, Math.round(+state.masterPtsToday || 0));
    return { day: today, today: Math.min(MASTER_DAY_CAP, used), cap: MASTER_DAY_CAP, left: Math.max(0, MASTER_DAY_CAP - used) };
  }
  /* 랭킹 마스터 스타 — 1승 +50⭐ · 하루(KST) 500⭐ 한도 (2026-12-11.4)
     포인트 한도(masterPtsDay/masterPtsToday)와 같은 방식으로 날짜별로 센다. */
  var MASTER_STAR_CAP = 500;
  var MASTER_STAR_WIN = 50;
  function mergeMasterStars(day, today) {
    var d = String(day || '').slice(0, 10);
    var v = Math.max(0, Math.round(+today || 0));
    var now = todayKST();
    if (!d || d > now) return false;
    if (String(state.masterStarDay || '') !== now) {
      state.masterStarDay = now;
      state.masterStarToday = (d === now ? Math.min(MASTER_STAR_CAP, v) : 0);
      return true;
    }
    var cv = Math.max(0, Math.round(+state.masterStarToday || 0));
    if (d === now && v > cv) { state.masterStarToday = Math.min(MASTER_STAR_CAP, v); return true; }
    return false;
  }
  function masterStars() {
    var today = todayKST();
    if (state.masterStarDay !== today) return { day: today, today: 0, cap: MASTER_STAR_CAP, left: MASTER_STAR_CAP };
    var used = Math.max(0, Math.round(+state.masterStarToday || 0));
    return { day: today, today: Math.min(MASTER_STAR_CAP, used), cap: MASTER_STAR_CAP, left: Math.max(0, MASTER_STAR_CAP - used) };
  }
  function awardMasterStars(win) {
    var res = { ok: false, stars: 0, raw: 0, capped: false, total: starsOf(), master: true };
    if (!state.signedIn) return res;
    if (!win) { res.ok = true; res.masterStar = masterStars(); return res; }
    var today = todayKST();
    if (state.masterStarDay !== today) { state.masterStarDay = today; state.masterStarToday = 0; }
    var used = Math.max(0, Math.round(+state.masterStarToday || 0));
    var left = Math.max(0, MASTER_STAR_CAP - used);
    var give = Math.min(MASTER_STAR_WIN, left);
    state.masterStarToday = used + give;
    res.ok = true; res.raw = MASTER_STAR_WIN; res.stars = give ? addStars(give) : 0;
    res.capped = MASTER_STAR_WIN > give;
    res.masterToday = state.masterStarToday;
    res.masterLeft = Math.max(0, MASTER_STAR_CAP - state.masterStarToday);
    res.masterCap = MASTER_STAR_CAP;
    res.masterDay = state.masterStarDay;
    res.total = starsOf();
    saveLocal();
    return res;
  }
  function train(id) {
    var c = byId(id);
    if (!c || !owned(id)) return { ok: false, why: '보유한 카드만 훈련할 수 있어요' };
    var lv = trainLv(id), mx = trainMaxOf(c);
    if (lv >= mx) return { ok: false, why: '이미 ' + mx + '훈 풀강이에요' + (mx < TRAIN_MAX ? ' (' + GRADE[c.g].nm + ' 카드는 ' + mx + '훈까지)' : '') };
    var cost = (lv + 1) * 100;
    if (pointsOf() < cost) return { ok: false, why: '포인트가 부족해요 · ' + (cost - pointsOf()) + 'P 더 필요', short: true };
    state.points = pointsOf() - cost;
    var add = trainAdd(id);
    var gain = rollAdd(c, TRAIN_UNIT);
    Object.keys(gain).forEach(function (k) { add[k] = (add[k] || 0) + gain[k]; });
    setTrain(id, lv + 1, add);
    emit(); updateCounters();
    return { ok: true, lv: lv + 1, cost: cost, gain: gain, add: add, total: pointsOf() };
  }
  function retrain(id) {
    var c = byId(id);
    if (!c || !owned(id)) return { ok: false, why: '보유한 카드만 재훈련할 수 있어요' };
    var lv = trainLv(id);
    if (lv <= 0) return { ok: false, why: '아직 훈련하지 않은 카드예요' };
    if (retrainOf() <= 0) return { ok: false, why: '재훈련권이 없어요 (5승마다 1장)' };
    state.retrain = retrainOf() - 1;
    /* 배분만 새로 굴린다 — 총합은 지금 카드에 쌓인 값 그대로 둔다.
       (옛 훈련분(훈당 +3)을 재훈련해도 +2 로 깎이지 않게 · BUILD 2026-12-11.12) */
    var curSum = trainSum(id), unit = lv * TRAIN_UNIT;
    var add = rollAdd(c, curSum > unit ? curSum : unit);
    setTrain(id, lv, add);
    emit(); updateCounters();
    return { ok: true, lv: lv, add: add, retrain: retrainOf() };
  }

  /* ============================================================
     4. 카드 → 게임 엔진 매핑
     40~110 카드 스탯을 엔진의 1~5 등급(5 초과 포함)으로 옮긴다.
     40 → 1.90, 60 → 2.95, 80 → 4.00, 99 → 5.00, 110 → 5.57
     ============================================================ */
  function rat(v) {
    var n = cl(+v || 40, 40, STAT_CAP);
    /* 40 → 1.90, 60 → 2.95, 80 → 4.00, 99 → 5.00 : 브론즈 기본팀도 옆집 꼬마들과 해볼 만하고,
       골드 카드는 확실히 다르게 느껴지는 폭.
       상한은 99 가 아니라 STAT_CAP(110)이다 — 0~99 구간 기울기(0.0525/점)를 그대로 이어
       100 → 5.05 · 102 → 5.15 · 110 → 5.57 로, 99(5.00)에서 잘리지 않고 그보다 강해진다.
       (매우 어려움 CPU 타자 100~102·투수 101, 훈련 15훈을 마친 플레이어 카드가 여기 걸린다) */
    return Math.round((1.9 + (n - 40) * 0.0525) * 100) / 100;
  }

  /* 카드별 구종 세트 고정 — 엔진 arsenalFor() 는 이름 해시로 4~6종을 뽑는다.
     실제 주무기와 어긋나는 카드는 여기서 못박아 둔다 (엔진보다 카드 데이터가 먼저다).
     신고 38 (2026-12-11, 임예잡기): 골드 체프먼에게 스플리터가 섞여 나왔다.
     주무기가 포심·슬라이더인 마무리라 스플리터를 빼고 슬라이더를 확정한다. */
  var PITCH_SET = {
    P191: ['FF', 'CT', 'SL', 'CH']      /* Aroldis Chapman (골드) — 포심 · 커터 · 슬라이더 · 체인지업 */
  };

  /* 🔻 임예잡기 몰래 -5 (BUILD 2026-12-14.3 · 지시 44·45·46 "임예잡기가 획득한 다이아 몰래 모든 능력치 5씩 내려")
     · 대상은 **딱 한 장** — 임예잡기가 지금 보유한 다이아 H014 (Yordan Alvarez).
       다른 다이아 카드·앞으로 새로 뽑는 다이아에는 붙지 않는다 (카드 ID 로 고정).
     · 계정 판별: 닉네임 '임예잡기' 또는 UID cb3a2df9-… (강화 예외 enhNoWin 과 같은 경로).
     · **보이는 값과 엔진 값 모두 -5** — effCard 안에서 훈련·강화를 더한 뒤 파워·정확·주루·수비
       (투수는 구속·구위·변화)를 5씩 빼므로 보관함·카드 상세·라인업·OVR 과 경기 능력치가 같이 내려간다.
     · 안내 문구·배지·토스트는 없다 — 화면 어디에도 '깎였다'고 쓰지 않는다.
     · 다른 계정·관리자·CPU·상대 덱에는 전혀 영향이 없다(상대 덱·CPU 는 cardWithBonus/playerOf(mine=false) 경로). */
  var STEALTH_DROP = 5;
  /* 대상은 딱 한 장 — 임예잡기가 지금 보유한 다이아 카드 H014 Yordan Alvarez.
     새로 뽑는 다른 다이아 카드에는 붙지 않는다 (카드 ID 로 고정). */
  var STEALTH_CARD_ID = 'H014';
  function stealthAccount() { return enhHoldAccount(); }
  function stealthDrop(card) {
    if (!card || card.cpu || card.base) return 0;
    if (String(card.id) !== STEALTH_CARD_ID) return 0;
    return stealthAccount() ? STEALTH_DROP : 0;
  }
  function playerOf(card0, pos, mine) {
    /* 훈련·강화 보너스와 임예잡기 다이아 -5 가 모두 effCard 에서 값에 반영된다.
       내 팀 카드(mine)만 깎는다 — 상대 덱·CPU 로 재현한 다른 사람 카드는 그대로. */
    var card = effCard(card0, !mine);
    function r(v) { return rat(+v || 0); }
    var v = visualFor(card);
    var p = {
      n: card.short, full: card.nm, cardId: card.id, grade: card.g, kind: card.kind,
      pos: pos, hand: card.hand || 'R', arm: card.form || 'three',
      ht: v.ht, build: v.build, hairStyle: v.hairStyle, glasses: !!v.glasses, capBack: !!v.capBack,
      chair: !!v.chair, cap: v.cap, hair: v.hair, skin: v.skin, tee: v.tee, jean: v.jean, sleeve: v.sleeve,
      cv: { pow: card.pow || 0, acc: card.acc || 0, spd: card.spd || 0, fld: card.fld || 0, velo: card.velo || 0, stuff: card.stuff || 0, brk: card.brk || 0 }
    };
    if (card.kind === 'pit') {
      p.bat = 1.30; p.pow = 1.15; p.spd = 1.50;
      p.fld = r(card.stuff);
      p.vel = r(card.velo); p.ctl = r(card.stuff); p.brk = r(card.brk);
      p.arm = FORM_ARM[card.form] || 'three';
      p.trait = FORM_FULL[card.form] + ' · ' + HAND_NAME[card.hand];
      /* 구종 세트 고정 카드 — arsenalFor() 가 이 배열을 그대로 쓴다 (p._arsenal 우선) */
      if (PITCH_SET[card.id]) p._arsenal = PITCH_SET[card.id].slice();
    } else {
      p.bat = r(card.acc); p.pow = r(card.pow); p.spd = r(card.spd); p.fld = r(card.fld);
      p.trait = card.pos + ' · ' + BAT_NAME[card.bat];
    }
    if (!BAT_STYLE[p.n]) BAT_STYLE[p.n] = batStyleFor(card);
    return p;
  }

  var benchPlayers = [];              // 이번 경기 불펜 (투수진의 불펜 4명)
  var teamNames = {};

  function uniqueName(p) {
    var n = p.n;
    if (!teamNames[n]) { teamNames[n] = 1; return n; }
    teamNames[n] += 1;
    return n + ' ' + teamNames[n];
  }

  function currentOrder() {
    var lu = state.lineup || defaultLineup();
    return lu.order.map(function (s) { return s; });
  }

  function naturalPos(c) {
    if (c.kind === 'pit') return 'P';
    return (FIELD_POS.indexOf(c.pos) >= 0 || c.pos === 'DH') ? c.pos : 'LF';
  }
  function makePlayer(id, pos) {
    var c = byId(id);
    if (!c || !owned(c.id)) return null;
    var p = playerOf(c, pos, true);          /* 내 팀 카드 — 임예잡기 다이아는 몰래 -5 (지시 44·45·46) */
    p.n = uniqueName(p);
    try { ROSTER_POS[p.n] = naturalPos(c); } catch (e) { }
    return p;
  }

  function applyTeam() {
    var lu = state.lineup || defaultLineup();
    var players = [];
    teamNames = {};
    lu.order.forEach(function (s) {
      var p = makePlayer(s.id, s.pos);
      if (p) players.push(p);
    });
    if (players.length !== 9) return false;
    MY_TEAM.players = players;
    /* 후보 3명 — 경기 중 대타·수비 교체로 들어간다 */
    MY_TEAM.bench = (lu.bench || []).map(function (id) {
      var c = byId(id);
      return c ? makePlayer(id, naturalPos(c)) : null;
    }).filter(Boolean);
    /* 투수진 — 선발 4명(첫 번째가 이번 경기 선발) · 불펜 4명 */
    function staffOf(ids) {
      return (ids || []).map(function (id) { return makePlayer(id, 'P'); }).filter(Boolean);
    }
    /* 선발 로테이션 — 휴식 중인 투수를 건너뛰고 이번 경기 선발을 선발진 맨 앞으로 */
    var rot = rotationOrder(lu.start);
    var startIds = rot.ids.slice();
    var keepId = '';
    try {
      if (typeof G !== 'undefined' && G.started && !G.over && MY_TEAM.pitcher && MY_TEAM.pitcher.cardId) keepId = MY_TEAM.pitcher.cardId;
    } catch (e) { }
    if (keepId && startIds.indexOf(keepId) >= 0) {
      startIds = [keepId].concat(startIds.filter(function (x) { return x !== keepId; }));
    }
    MY_TEAM.staff = { start: staffOf(startIds), bull: staffOf(lu.bull) };
    MY_TEAM.rotPick = rot.pick;
    MY_TEAM.pitcher = MY_TEAM.staff.start[0] || MY_TEAM.staff.bull[0] || null;
    if (MY_TEAM.pitcher) MY_TEAM.pitcher.pos = 'P';
    benchPlayers = MY_TEAM.staff.bull.slice();
    /* B1 — 카드로 만든 선수도 ALL_PLAYERS 에 등록한다.
       결과 판 투수 기록·최우수 투수(pickTopPitcher)와 markPitcher 가
       G.pitOrder 에 쌓인 '이름'을 ALL_PLAYERS[n] 으로 역참조하기 때문에,
       등록이 없으면 우리 팀 카드 투수가 표에서 통째로 빠졌다. */
    try {
      players.concat(MY_TEAM.bench, MY_TEAM.staff.start, MY_TEAM.staff.bull).forEach(function (p) {
        if (p && p.n) ALL_PLAYERS[p.n] = p;
      });
    } catch (e) { }
    /* 유니폼: 카드 선수도 팀 키트를 입힌다 (예전엔 모두 같은 파랑이라 상대와 구분이 안 됐다) */
    try { if (window.dressTeam && window.MY_KIT) window.dressTeam(MY_TEAM, window.MY_KIT); } catch (e) { }
    return true;
  }

  function refreshTeam() {
    applyTeam();
    try {
      if (!G.started) { applyPark(G.park); paintPark(); }
      else { buildFielders(); }
      buildActs(); rebuildLayers(); updateHud();
    } catch (e) { }
  }

  /* ============================================================
     4-b. 난이도별 상대 팀 로스터
     · 네 난이도 모두 **CPU 전용 선수 카드**(플레이어 카드풀과 별개 ID `X0xx`~`X3xx`)를 쓴다.
       플레이어가 보유한 카드(브론즈 `H090` 등)의 스탯은 절대 건드리지 않는다.
     · BUILD 2026-12-14.2 — 네 팀 모두 각 능력치를 **+2 더** 올렸다(CPU_STAT_BONUS = 2 · 지시 42·43).
       로스터 17명(타자 12+투수 5) 평균: 쉬움 55→57 · 보통 72→74 · 어려움 81→83 · 매우 어려움 96→98.
       화면의 `로스터 평균`(타순 9+후보 3+투수 전원): +2 씩 같이 올라간다.
     · BUILD 2026-12-10.4 — 네 팀 모두 각 능력치를 +3 상향했다.
       로스터 17명(타자 12+투수 5) 평균: 쉬움 52→55 · 보통 69→72 · 어려움 78→81 · 매우 어려움 93→96.
       화면의 `로스터 평균`(타순 9+후보 3+투수 전원 = 쉬움 15명 · 나머지 17명): 쉬움 55 · 보통 72 · 어려움 81 · 매우 어려움 96.
     · 99가 넘는 스탯(100~102)은 OVR·경기력 모두 그대로 쓴다 — `ovrOf()` 는 자르지 않고,
       엔진 `rat()` 상한도 BUILD 2026-12-10.5부터 99 → 110(STAT_CAP)으로 넓혀 100~102가 실제 경기력에 들어간다.
     · 난이도를 한 칸 당겼으므로 보통이 예전 어려움, 어려움이 예전 매우 어려움 수준이다.
     ============================================================ */
  var CPU_BY_ID = {};
  var CPU_ROSTER_CACHE = {};
  /* CPU 전용 카드 일괄 상향 (BUILD 2026-12-14.2 · 지시 42·43 "모든 cpu 오버롤 2씩 올리고")
     네 난이도(쉬움·보통·어려움·매우 어려움) 로스터의 타자·후보·투수·불퍌 모든 카드의
     능력치(파워·정확·주루·수비 / 구속·구위·변화)에 +2. 난이도별 다른 타격·수비 계수는 그대로 둔다. */
  var CPU_STAT_BONUS = 2;
  function cpuBat(id, nm, pos, bat, pow, acc, spd, fld, g) {
    var b = CPU_STAT_BONUS;
    var c = mkBatter([id, nm, g || 'G', pos, bat, (+pow || 0) + b, (+acc || 0) + b, (+spd || 0) + b], false);
    c.cpu = true; c.fld = cl((+fld || 0) + b, 40, 110);
    CPU_BY_ID[id] = c;
    return c;
  }
  function cpuPit(id, nm, hand, form, velo, stuff, brk, g) {
    var b = CPU_STAT_BONUS;
    var c = mkPitcher([id, nm, g || 'G', hand, form, (+velo || 0) + b, (+stuff || 0) + b, (+brk || 0) + b], false);
    c.cpu = true;
    CPU_BY_ID[id] = c;
    return c;
  }
  /* CPU 로스터 한 벌 — 타자 9(+벤치 3) · 투수 4(선발 1+불펜 3) */
  function cpuRoster(tier, nm, tag, bats, bench, pits, bull, g, tierLabel) {
    var p = 'X' + tier;
    bats.forEach(function (r, i) { cpuBat(p + 'B' + (i + 1), r[0], r[1], r[2], r[3], r[4], r[5], r[6], g); });
    bench.forEach(function (r, i) { cpuBat(p + 'N' + (i + 1), r[0], r[1], r[2], r[3], r[4], r[5], r[6], g); });
    pits.forEach(function (r, i) { cpuPit(p + 'P' + (i + 1), r[0], r[1], r[2], r[3], r[4], r[5], g); });
    bull.forEach(function (r, i) { cpuPit(p + 'R' + (i + 1), r[0], r[1], r[2], r[3], r[4], r[5], g); });
    var order = bats.map(function (r, i) { return [p + 'B' + (i + 1), r[1]]; });
    var benchIds = bench.map(function (r, i) { return p + 'N' + (i + 1); });
    var start = [p + 'P1'];
    var bullIds = pits.slice(1).map(function (r, i) { return p + 'P' + (i + 2); })
      .concat(bull.map(function (r, i) { return p + 'R' + (i + 1); }));
    CPU_ROSTER_CACHE[tier] = { nm: nm, tier: tierLabel || 'CPU 전용 카드', tag: tag, order: order, bench: benchIds, start: start, bull: bullIds };
    return CPU_ROSTER_CACHE[tier];
  }
  /* 쉬움 — 옆집 꼬마들. 플레이어 브론즈 카드와 같은 이름·포지션이지만 CPU 전용 카드로 따로 만들어
     보유 카드 스탯은 그대로 두고 상대만 +3 한다 (브론즈 OVR 49~55 → 52~58 · 2026-12-14.2 에 +2 더 = 54~60) */
  cpuRoster(0, '옆집 꼬마들', '쉬움',
    [['Jung Hoo Lee', 'CF', 'L', 43, 67, 57, 52], ['Jeff McNeil', '2B', 'L', 45, 63, 55, 50],
     ['Nathaniel Lowe', '1B', 'L', 51, 61, 43, 43], ['Masyn Winn', 'SS', 'R', 47, 55, 63, 55],
     ['Alejandro Kirk', 'C', 'R', 51, 63, 43, 53], ['Maikel Garcia', '3B', 'R', 45, 61, 65, 51],
     ['Christian Yelich', 'LF', 'L', 55, 61, 55, 47], ['Mickey Moniak', 'RF', 'L', 53, 51, 55, 47],
     ['Justin Turner', 'DH', 'R', 51, 61, 43, 43]],
    [['Ceddanne Rafaela', '2B', 'R', 51, 53, 69, 52], ['Luis Arraez', 'LF', 'L', 45, 69, 53, 47], ['Spencer Torkelson', '1B', 'R', 63, 53, 45, 44]],
    [['Kyle Hendricks', 'R', 'TQ', 43, 51, 61], ['Jordan Montgomery', 'L', 'TQ', 49, 55, 59], ['Seth Lugo', 'R', 'OV', 53, 57, 63]],
    [], 'B', '브론즈');
  /* 보통 — 예전 '어려움' 수준 (OVR 67~77 · +2 상향 적용) */
  cpuRoster(1, '옆집 라이벌', '보통',
    [['번개', 'CF', 'R', 75, 77, 79, 81], ['솔개', '2B', 'L', 71, 79, 73, 77],
     ['무쇠', '1B', 'R', 83, 75, 59, 73], ['물결', 'SS', 'S', 69, 81, 77, 79],
     ['곰', 'C', 'R', 81, 73, 53, 75], ['독수리', '3B', 'R', 77, 75, 61, 77],
     ['느티', 'LF', 'R', 73, 77, 65, 75], ['참새', 'RF', 'L', 69, 79, 71, 77],
     ['소나기', 'DH', 'L', 81, 73, 51, 69]],
    [['잔디', '2B', 'R', 69, 75, 69, 75], ['들꽃', 'LF', 'L', 67, 77, 65, 73], ['먼지', '1B', 'R', 77, 71, 53, 71]],
    [['강철', 'R', 'OV', 77, 75, 71], ['서리', 'L', 'TQ', 73, 77, 73], ['안개', 'R', 'SD', 71, 75, 79]],
    [['고추', 'R', 'OV', 75, 73, 71], ['이슬', 'L', 'TQ', 69, 75, 77]]);
  /* 어려움 — 예전 '매우 어려움'(골드 올스타) 수준 (OVR 75~87 · +2 상향 적용) */
  cpuRoster(2, '옆집 올스타', '어려움',
    [['폭풍', 'CF', 'R', 83, 85, 87, 91], ['천둥', '2B', 'S', 79, 87, 81, 89],
     ['화강암', '1B', 'L', 91, 83, 65, 85], ['회오리', 'SS', 'R', 77, 87, 85, 91],
     ['백호', 'C', 'R', 91, 81, 57, 87], ['매', '3B', 'R', 85, 83, 67, 89],
     ['느릅', 'LF', 'L', 81, 85, 71, 85], ['물수리', 'RF', 'R', 77, 87, 77, 89],
     ['불꽃', 'DH', 'L', 91, 81, 55, 77]],
    [['한울', '2B', 'R', 81, 83, 75, 85], ['가람', 'CF', 'L', 77, 85, 79, 87], ['노을', 'RF', 'R', 85, 79, 61, 83]],
    [['마그마', 'R', 'OV', 89, 85, 81], ['빙하', 'L', 'TQ', 83, 87, 85], ['유성', 'R', 'SD', 85, 83, 89]],
    [['파도', 'R', 'OV', 85, 81, 81], ['서리', 'L', 'TQ', 81, 85, 87]]);
  /* 매우 어려움 — 새 최상단. 전설 카드 (OVR 91~100 · +2 상향 적용) */
  cpuRoster(3, '옆집 전설', '매우 어려움',
    [['극광', 'CF', 'R', 95, 99, 99, 99], ['뢰신', '2B', 'S', 95, 100, 95, 99],
     ['강철왕', '1B', 'L', 102, 99, 83, 97], ['질풍', 'SS', 'R', 91, 100, 99, 101],
     ['흑호', 'C', 'R', 102, 97, 77, 98], ['용암', '3B', 'R', 100, 97, 87, 99],
     ['심연', 'LF', 'L', 97, 99, 91, 98], ['백조', 'RF', 'R', 93, 100, 95, 99],
     ['태양', 'DH', 'L', 102, 97, 75, 91]],
    [['성운', '2B', 'R', 95, 97, 91, 97], ['혜성', 'CF', 'L', 93, 98, 95, 98], ['화신', '1B', 'R', 99, 95, 81, 95]],
    [['천재', 'R', 'OV', 101, 99, 97], ['설왕', 'L', 'TQ', 99, 100, 98], ['그림자', 'R', 'SD', 97, 99, 101]],
    [['화영', 'R', 'OV', 99, 97, 99], ['빙혼', 'L', 'UN', 95, 98, 100]]);

  var OPP_ROSTERS = {
    0: CPU_ROSTER_CACHE[0],
    1: CPU_ROSTER_CACHE[1],
    2: CPU_ROSTER_CACHE[2],
    3: CPU_ROSTER_CACHE[3]
  };

  function opponentOf(diff) { return OPP_ROSTERS[cl(diff | 0, 0, 3)] || OPP_ROSTERS[1]; }

  /* 보유 여부와 상관없이 카드로 상대 선수를 만든다 */
  function oppPlayer(id, pos) {
    var c = byId(id);
    if (!c) return null;
    return playerOf(c, pos);
  }

  /* 상대 팀을 난이도 로스터로 교체한다. 경기 중에는 바꾸지 않는다(force 로만). */
  function applyOpponent(diff, force) {
    if (!force && typeof G !== 'undefined' && G.started) return false;
    var spec = opponentOf(diff);
    var players = spec.order.map(function (o) { return oppPlayer(o[0], o[1]); }).filter(Boolean);
    if (players.length !== 9) return false;
    OP_TEAM.players = players;
    OP_TEAM.bench = (spec.bench || []).map(function (id) {
      var c = byId(id);
      return c ? oppPlayer(id, naturalPos(c)) : null;
    }).filter(Boolean);
    function staffOf(ids) { return (ids || []).map(function (id) { return oppPlayer(id, 'P'); }).filter(Boolean); }
    OP_TEAM.staff = { start: staffOf(spec.start), bull: staffOf(spec.bull) };
    OP_TEAM.pitcher = OP_TEAM.staff.start[0] || OP_TEAM.staff.bull[0] || null;
    if (OP_TEAM.pitcher) OP_TEAM.pitcher.pos = 'P';
    OP_TEAM.name = spec.nm;
    OP_TEAM.full = spec.nm;
    OP_TEAM.tier = spec.tier;
    OP_TEAM.diff = cl(diff | 0, 0, 3);
    /* 로스터 원본·이름표를 이 로스터로 바꿔 둔다 (restoreRoster('B') 가 카드 선수를 되돌려 쓴다) */
    players.concat(OP_TEAM.bench).forEach(function (p) {
      ALL_PLAYERS[p.n] = p;
      var c = byId(p.cardId);
      ROSTER_POS[p.n] = c ? naturalPos(c) : p.pos;
    });
    /* 선발·불펜 투수도 이름표에 올려 둔다 (rotateOpponent 의 선발 로테이션이 찾는다) */
    OP_TEAM.staff.start.concat(OP_TEAM.staff.bull).forEach(function (p) {
      if (!p) return;
      ALL_PLAYERS[p.n] = p;
      ROSTER_POS[p.n] = 'P';
    });
    if (typeof ROSTER_BASE !== 'undefined' && ROSTER_BASE.B) {
      ROSTER_BASE.B = { players: players.map(function (p) { return p.n; }), bench: OP_TEAM.bench.map(function (p) { return p.n; }) };
    }
    if (typeof OP_ROT !== 'undefined' && OP_ROT.push) {
      OP_ROT.length = 0;
      if (OP_TEAM.staff.start[0]) OP_ROT.push(OP_TEAM.staff.start[0].n);
    }
    /* 상대 유니폼: 우리 팀과 색이 겹치지 않는 키트를 상대 이름으로 고른다 */
    try { if (window.dressTeam && window.pickOpKit) window.dressTeam(OP_TEAM, window.pickOpKit(spec.nm)); } catch (e) { }
    return true;
  }

  /* 화면 미리보기용 — 이름·등급·포지션·평균 능력치 */
  function opponentPreview(diff) {
    var spec = opponentOf(diff);
    function rows(list, kind) {
      return (list || []).map(function (x) {
        var id = String(x).split(':')[0];
        var pos = String(x).split(':')[1] || '';
        var c = byId(id);
        if (!c) return null;
        return {
          id: c.id, nm: c.short, g: c.g, ovr: ovrOf(c), kind: kind || (c.kind === 'pit' ? 'pit' : 'bat'),
          pos: pos || (c.kind === 'pit' ? 'P' : c.pos),
          stats: statsOf(c), grade: gradeName(c.g),
          label: c.kind === 'pit' ? (FORM_FULL[c.form] + ' · ' + HAND_NAME[c.hand]) : (c.pos + ' · ' + BAT_NAME[c.bat])
        };
      }).filter(Boolean);
    }
    var batters = rows(spec.order.map(function (o) { return o[0] + ':' + o[1]; }), 'bat');
    var bench = rows(spec.bench, 'bat');
    var starters = rows(spec.start, 'pit');
    var bull = rows(spec.bull, 'pit');
    /* 로스터 전체 평균 — 타순 9 + 후보 3 + 투수 전원 (쉬움 15명 · 나머지 17명) */
    var all = batters.concat(bench, starters, bull);
    var sum = 0;
    all.forEach(function (r) { sum += r.ovr; });
    return {
      nm: spec.nm, tier: spec.tier, tag: spec.tag, diff: cl(diff | 0, 0, 3),
      batters: batters, bench: bench, starters: starters, bull: bull,
      avg: all.length ? Math.round(sum / all.length) : 0
    };
  }

  /* ============================================================
     5. 화면 조각
     ============================================================ */
  function el(id) { return doc.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  var toastTimer = 0;
  function ctoast(text) {
    var t = el('cardToast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function gradeName(g) { return GRADE[g].nm; }
  function posLabel(c) { return c.kind === 'pit' ? ('투수 · ' + FORM_FULL[c.form]) : (c.pos + ' · ' + BAT_NAME[c.bat]); }
  function statsOf(c0) {
    var c = effCard(c0);
    return c.kind === 'pit'
      ? [['구속', c.velo], ['구위', c.stuff], ['변화', c.brk], ['수비', c.fld]]
      : [['파워', c.pow], ['정확', c.acc], ['주루', c.spd], ['수비', c.fld]];
  }
  function miniStats(c) {
    var s = statsOf(c);
    return s.slice(0, 3).map(function (r) {
      return '<u>' + r[0].slice(0, 1) + '</u><b>' + r[1] + '</b>';
    }).join(' ');
  }

  /* ---------- 타이틀 카운터 ---------- */
  function packSummary() {
    var parts = [];
    PACK_ORDER.forEach(function (t) {
      var n = state.packsBy[t] | 0;
      if (n > 0) parts.push(PACKS[t].tag + ' ' + n);
    });
    if (!parts.length) return '없음';
    /* 종류가 6가지라 머리말을 다 쓰면 제목이 밀려 줄바꿔 된다 — 앞 3개만 */
    return parts.slice(0, 3).join(' · ') + (parts.length > 3 ? ' 외 ' + (parts.length - 3) : '');
  }
  /* 보관함·팩·포인트·훈수·라인업을 완전히 비운다 (계정 전환·로그아웃) */
  function wipeLocalState() {
    state.owned = {};
    BASE_CARDS.forEach(function (c) { state.owned[c.id] = 1; });
    state.packsBy = zeroPacks();
    syncPacks();
    state.lineup = autoLineup();
    state.signedIn = false; state.admin = false;
    state.points = 0; state.retrain = 0; state.rtPaid = null; state.train = {}; state.enh = {}; state.rest = {};
    state.stars = 0; state.zigzagBalls = 0; state.specBalls = {}; state.lastLoginRewardAt = 0;
    state.walletAt = 0; state.coin = { w: 0, l: 0, last: [] };
    state.notice = null;             /* 📢 공고 보상 플래그 — 다른 계정으로 넘어갈 때 초기화 */
    state.cardsAt = 0; cardsSnap = cardsSig();
    walletSnap.p = null; walletSnap.s = null;
    state.masterPtsDay = ''; state.masterPtsToday = 0;
    state.lastCheckin = ''; state.packSel = '';
    saveLocal(); refreshTeam(); updateCounters();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    if (el('cardSheet') && el('cardSheet').classList.contains('show')) closeCard();
  }

  function updateCounters() {
    var baseOwn = baseOwnedCount(), poolOwn = ownedPoolCount();
    var c = el('collCnt'); if (c) c.textContent = poolOwn;
    var pt = el('ptChip');
    if (pt) pt.innerHTML = '<b>' + pointsOf().toLocaleString('ko-KR') + '</b>P · <b class="str">' + starsOf().toLocaleString('ko-KR') + '</b>⭐' + (retrainOf() ? ' <i>🎟' + retrainOf() + '</i>' : '');
    var wl = el('walletLine');
    if (wl) wl.innerHTML = '<span>💰 <b>' + pointsOf().toLocaleString('ko-KR') + '</b> P</span>' +
      '<span>⭐ <b>' + starsOf().toLocaleString('ko-KR') + '</b> 스타</span>' +
      (retrainOf() ? '<span>🎟 <b>' + retrainOf() + '</b> 재분배권</span>' : '') +
      (zigzagOf() ? '<span>⚡ <b>' + zigzagOf() + '</b> 지그재그 공</span>' : '') +
      (specTotal() ? '<span>✦ <b>' + specTotal() + '</b> 특수 공</span>' : '');
    var sw = el('shopWallet');
    if (sw) sw.textContent = pointsOf().toLocaleString('ko-KR') + 'P · ' + starsOf().toLocaleString('ko-KR') + '⭐';
    var p = el('packCnt'); if (p) p.textContent = state.packs;
    var pb = el('packCnt');
    if (pb && pb.parentNode) pb.parentNode.classList.toggle('hot', state.packs > 0);
    var po = el('packOwn'); if (po) po.textContent = '보유 팩 ' + state.packs + (state.packs ? ' · ' + packSummary() : '');
    var cs = el('collSum');
    if (cs) cs.textContent = '보유 ' + poolOwn + ' / ' + POOL_TOTAL + (baseOwn ? ' (+기본 ' + baseOwn + ')' : '');
    /* 타이틀 선발 로테이션 줄 — 이번 경기 선발과 휴식 중인 투수 */
    var rl = el('rotLine');
    if (rl) {
      var ids = (state.lineup && state.lineup.start) || [];
      var cur = inGameStarterId();
      var pick = cur ? { id: cur, rest: restOf(cur), fallback: false } : rotationPick(ids);
      var pc = pick ? byId(pick.id) : null;
      if (!pc) {
        rl.innerHTML = '';
      } else {
        var rest = ids.filter(function (id) {
          var x = byId(id); return x && x.kind === 'pit' && restOf(id) > 0;
        }).map(function (id) { return esc(byId(id).short) + '(' + restOf(id) + ')'; });
        rl.innerHTML = '선발 로테이션 · 이번 경기 <b>' + esc(pc.short) + '</b>' +
          (pick.fallback ? ' <span class="rt-rest">· 전원 휴식 · 임시 등판</span>' : '') +
          (rest.length ? ' <span class="rt-rest">· 휴식 ' + rest.join(' ') + '</span>' : '');
      }
    }
  }

  /* ---------- 보관함 ---------- */
  var FILT = { own: 'all', grade: 'all', kind: 'all' };

  function renderColl() {
    var grid = el('collGrid');
    if (!grid) return;
    var list = CARDS.filter(function (c) {
      var o = owned(c.id);
      if (FILT.own === 'own' && !o) return false;
      if (FILT.own === 'lock' && o) return false;
      if (FILT.grade !== 'all' && c.g !== FILT.grade) return false;
      if (FILT.kind !== 'all' && c.kind !== FILT.kind) return false;
      return true;
    });
    list.sort(function (a, b) {
      var oa = owned(a.id) ? 0 : 1, ob = owned(b.id) ? 0 : 1;
      if (oa !== ob) return oa - ob;                 // 보유한 카드를 먼저
      if (a.g !== b.g) return GRADE[b.g].order - GRADE[a.g].order;
      if (a.kind !== b.kind) return a.kind === 'bat' ? -1 : 1;
      var pa = POS_ORDER.indexOf(a.pos), pb = POS_ORDER.indexOf(b.pos);
      if (pa !== pb) return pa - pb;
      return a.nm.localeCompare(b.nm);
    });
    if (!list.length) {
      grid.innerHTML = '<div class="rank-empty" style="grid-column:1/-1">조건에 맞는 카드가 없어요.</div>';
      return;
    }
    grid.innerHTML = list.map(function (c) {
      var o = owned(c.id);
      var tlv = trainLv(c.id);
      var elv = enhLv(c.id);
      return '<button type="button" class="ctile g-' + c.g + (o ? '' : ' lock') + '" data-id="' + c.id + '">' +
        '<span class="ovr">' + ovrOf(c) + '</span>' +
        (elv ? '<span class="enlv">+' + elv + '강</span>' : '') +
        (tlv ? '<span class="trlv">+' + tlv + '훈</span>' : '') +
        '<span class="cf">' + faceSVG(visOf(c)) + '</span>' +
        '<b>' + esc(c.short) + '</b>' +
        '<i>' + esc(posLabel(c)) + '</i>' +
        '<span class="cs">' + miniStats(c) + '</span>' +
        (o ? '<span class="cc">' + (o > 1 ? '×' + o : '보유') + '</span>' : '<span class="cl">🔒</span>') +
        '</button>';
    }).join('');
    updateCounters();
  }

  function openColl() {
    renderColl();
    el('collSheet').classList.add('show');
  }
  function closeColl() { el('collSheet').classList.remove('show'); }

  /* ---------- 카드 상세 ---------- */
  var openCardId = null;
  var enhPick = '';        /* 이번에 고른 강화 능력치 키(pow/acc/spd · velo/stuff/brk) */
  var enhArmed = false;    /* 한 번 더 눌러 확인 — 실패 시 카드 삭제 경고 */

  /* 강화 칸 — 단계·다음 확률·비용·능력치 선택·실패 시 삭제 경고 */
  function enhBoxHTML(c, o, elv, eadd) {
    if (!o) return '';
    if (!enhOkCard(c)) {
      return '<div class="enbox base">' +
        '<div class="trhd"><span>강화 <b>+0강</b> / +5</span><em>기본 카드</em></div>' +
        '<div class="trnote">기본 13명 카드는 게임 진행 보호를 위해 강화할 수 없어요 · 뽑기에서 얻은 카드부터 강화할 수 있습니다</div>' +
        '</div>';
    }
    var pool = enhPoolOf(c);
    if (pool.indexOf(enhPick) < 0) enhPick = pool[0];
    var max = elv >= ENH_MAX;
    var pct = enhPct(c.id);
    var adm = isAdminNow();            /* 관리자 — 실패 없음(2026-12-14.1) */
    var gainTxt = pool.filter(function (k) { return eadd[k]; }).map(function (k) { return statNm(k) + ' +' + eadd[k]; }).join(' · ');
    var picks = pool.map(function (k) {
      return '<button type="button" data-enh="' + k + '"' + (k === enhPick ? ' class="on"' : '') + '>' + statNm(k) + ' <b>+' + ENH_ADD + '</b></button>';
    }).join('');
    var act = '';
    if (max) {
      act = '<div class="trnote">5강 풀강 — 더 강화할 수 없습니다 (최대 +5강 · 능력치 최대 +' + (ENH_MAX * ENH_ADD) + ')</div>';
    } else if (enhArmed) {
      act = '<div class="enconf">' + (adm
          ? '관리자 계정은 <b>실패 없이 무조건 성공</b>합니다. 강화할까요?'
          : '실패하면 <b>' + esc(c.short) + '</b> 카드가 삭제됩니다. 정말 강화할까요?') +
        '<div class="btnrow"><button type="button" class="danger" id="enYes">강화 실행 · ' + ENH_COST + 'P</button>' +
        '<button type="button" class="ghost" id="enNo">취소</button></div></div>';
    } else {
      act = '<div class="btnrow trbtns"><button type="button" id="enGo"' + (pointsOf() < ENH_COST ? ' class="short"' : '') + '>강화하기 · ' + ENH_COST + 'P</button></div>';
    }
    return '<div class="enbox">' +
      '<div class="trhd"><span>강화 <b>+' + elv + '강</b> / +5</span><em>' +
        (adm ? (max ? '' : '관리자 · 성공 100%') : (elv ? '능력치 +' + enhSum(c.id) : (max ? '' : '성공 ' + Math.round(pct * 100) + '%'))) + '</em></div>' +
      (gainTxt ? '<div class="trgain">' + gainTxt + '</div>' : '') +
      (max ? '' : '<div class="enpick">' + picks + '</div>') +
      (max ? '' : (adm
        ? '<div class="enwarn">🛡️ 관리자 계정 · 실패 없이 <b>무조건 성공</b>합니다 · 1회 ' + ENH_COST + 'P</div>'
        : '<div class="enwarn">⚠ 실패하면 이 카드가 삭제됩니다 · 1회 ' + ENH_COST + 'P' +
          ' · 다음 성공 확률 <b>' + Math.round(pct * 100) + '%</b></div>')) +
      '<div class="trwallet">내 포인트 <b>' + pointsOf().toLocaleString('ko-KR') + 'P</b></div>' +
      act +
      '</div>';
  }

  function openCard(id) {
    var c = byId(id);
    if (!c) return;
    if (openCardId !== id) { enhPick = ''; enhArmed = false; }
    openCardId = id;
    var o = owned(id);
    var eff = effCard(c), tadd = trainAdd(id), tlv = trainLv(id);
    var eadd = enhAdd(id), elv = enhLv(id);
    var keys = c.kind === 'pit'
      ? [['구속', 'velo'], ['구위', 'stuff'], ['변화', 'brk'], ['수비', 'fld']]
      : [['파워', 'pow'], ['정확', 'acc'], ['주루', 'spd'], ['수비', 'fld']];
    var st = keys.map(function (r) {
      var v = Math.round(eff[r[1]] || 0), b = tadd[r[1]] || 0, e2 = eadd[r[1]] || 0;
      return '<div class="cbar"><span>' + r[0] + '</span><i><s style="width:' + Math.round(cl((Math.max(40, v) - 40) / 59 * 100, 0, 100)) + '%"></s></i><u>' + v +
        (b ? '<em class="trb">+' + b + '</em>' : '') + (e2 ? '<em class="enb">+' + e2 + '</em>' : '') + '</u></div>';
    }).join('');
    var gainTxt = Object.keys(tadd).map(function (k) { return statNm(k) + ' +' + tadd[k]; }).join(' · ');
    var nextCost = trainNextCost(id) || 0;
    var tmax = trainMaxOf(c);
    var trBox = '';
    if (o) {
      trBox =
        '<div class="trbox">' +
          '<div class="trhd"><span>훈련 <b>' + tlv + ' / ' + tmax + '훈</b></span>' +
            '<em>' + (tlv ? '능력치 +' + trainSum(id) : '아직 훈련 전') + '</em></div>' +
          (tlv ? '<div class="trgain">' + gainTxt + '</div>' : '') +
          '<div class="trnote">' + (tmax === TRAIN_MAX ? '골드·다이아·플래티넘·레전드 카드는 15훈까지' : '브론즈·실버 카드는 10훈까지 (골드 이상은 15훈)') + '</div>' +
          '<div class="trwallet">내 포인트 <b>' + pointsOf().toLocaleString('ko-KR') + 'P</b> · 재훈련권 <b>' + retrainOf() + '장</b></div>' +
          '<div class="btnrow trbtns">' +
            (tlv < tmax
              ? '<button type="button" id="trGo">훈련하기 · ' + nextCost.toLocaleString('ko-KR') + 'P</button>'
              : '<button type="button" id="trGo" disabled>' + tmax + '훈 풀강</button>') +
            '<button type="button" class="ghost" id="trRe"' + (tlv && retrainOf() ? '' : ' disabled') + '>재훈련권' + (retrainOf() ? ' ' + retrainOf() + '장' : ' 없음') + '</button>' +
          '</div>' +
        '</div>';
    }
    var body = el('cardBody');
    var enBox = enhBoxHTML(c, o, elv, eadd);
    body.innerHTML =
      '<div class="cdet">' +
        '<div class="big">' + faceSVG(visOf(c)) + '</div>' +
        '<div class="nm">' + esc(c.short) + '</div>' +
        (c.nm !== c.short ? '<div class="en">' + esc(c.nm) + '</div>' : '<div class="en">' + esc(posLabel(c)) + '</div>') +
        '<div class="tags"><span class="tag g-' + c.g + '">' + gradeName(c.g) + '</span>' +
          '<span class="tag ovr-tag">평균 <b>' + ovrOf(c) + '</b></span>' +
          (elv ? '<span class="tag enh-tag">+' + elv + '강</span>' : '') +
          '<span class="tag">' + esc(posLabel(c)) + '</span>' +
          (c.kind === 'pit' ? '<span class="tag">' + FORM_NAME[c.form] + ' · ' + HAND_NAME[c.hand] + '</span>' : '') +
        '</div>' +
        '<div class="bars">' + st + '</div>' +
        trBox +
        enBox +
        '<div class="own">' + (o ? ('보유 중 · 보관함 ' + (o > 1 ? '×' + o : '1장')) : '아직 획득하지 못한 카드') + '</div>' +
        '<div class="btnrow">' +
          (o ? '<button type="button" id="cardToLu">라인업에 넣기</button>'
             : '<button type="button" class="ghost" id="cardGoPack">카드 뽑기에서 만나기</button>') +
          '<button type="button" class="ghost" id="cardClose2">닫기</button>' +
        '</div>' +
      '</div>';
    el('cardTitle').textContent = o ? '선수 카드' : '미획득 카드';
    var toLu = el('cardToLu');
    if (toLu) toLu.addEventListener('click', function () { goLineupFor(c); });
    var gp = el('cardGoPack');
    if (gp) gp.addEventListener('click', function () { closeCard(); closeColl(); openPacks(); });
    var cl2 = el('cardClose2');
    if (cl2) cl2.addEventListener('click', closeCard);
    var trGo = el('trGo');
    if (trGo) trGo.addEventListener('click', function () {
      var res = train(c.id);
      if (!res.ok) { ctoast(res.why); return; }
      var g = Object.keys(res.gain).map(function (k) { return statNm(k) + ' +' + res.gain[k]; }).join(' · ');
      ctoast((res.lv) + '훈 완료! ' + g + ' (−' + res.cost + 'P)');
      openCard(c.id);
      if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    });
    /* 강화 — 능력치 선택 → 강화하기 → (한 번 더 확인) 실행 */
    Array.prototype.forEach.call(body.querySelectorAll('[data-enh]'), function (b) {
      b.addEventListener('click', function () {
        enhPick = b.getAttribute('data-enh');
        enhArmed = false;
        openCard(c.id);
        try { beep('catch'); } catch (e) { }
      });
    });
    var enGo = el('enGo');
    if (enGo) enGo.addEventListener('click', function () {
      if (!enhPick) { ctoast('강화할 능력치를 먼저 골라 주세요'); return; }
      if (pointsOf() < ENH_COST) { ctoast('포인트가 부족해요 · ' + (ENH_COST - pointsOf()) + 'P 더 필요'); return; }
      enhArmed = true;                 /* 실패하면 카드가 삭제된다 — 한 번 더 확인 */
      openCard(c.id);
    });
    var enNo = el('enNo');
    if (enNo) enNo.addEventListener('click', function () { enhArmed = false; openCard(c.id); });
    var enYes = el('enYes');
    if (enYes) enYes.addEventListener('click', function () {
      var res = enhance(c.id, enhPick);
      enhArmed = false;
      if (!res.ok) { ctoast(res.why); if (res.needPick) openCard(c.id); return; }
      if (res.win) {
        ctoast('강화 성공! +' + res.lv + '강 · ' + statNm(res.stat) + ' +' + res.gain + ' (−' + res.cost + 'P)');
        try { banner('강화 성공', '+' + res.lv + '강 · ' + statNm(res.stat) + ' +' + res.gain + ' · 내 포인트 ' + res.total.toLocaleString('ko-KR') + 'P'); } catch (e) { }
        try { beep('hr'); } catch (e) { }
        openCard(c.id);
        if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
        return;
      }
      /* 실패 — 카드 삭제 */
      try { beep('out'); } catch (e) { }
      try { banner('강화 실패 · 카드 삭제', res.name + (res.deleted ? ' 카드를 잃었습니다' : ' 1장 삭제 (×' + res.left + ' 남음)'), 'warn'); } catch (e) { }
      if (res.deleted) {
        var fix = res.lineup && res.lineup.length ? ' · 라인업 자동 교체: ' + res.lineup.join(', ') : '';
        ctoast('강화 실패 · ' + res.name + ' 카드가 삭제됐어요' + fix);
        closeCard();
        if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
        updateCounters();
        return;
      }
      ctoast('강화 실패 · ' + res.name + ' 1장 삭제 (×' + res.left + ' 남음)');
      openCard(c.id);
      if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    });
    var trRe = el('trRe');
    if (trRe) trRe.addEventListener('click', function () {
      var res = retrain(c.id);
      if (!res.ok) { ctoast(res.why); return; }
      var g = Object.keys(res.add).map(function (k) { return statNm(k) + ' +' + res.add[k]; }).join(' · ');
      ctoast('재훈련 완료 · ' + res.lv + '훈 유지 · ' + g);
      openCard(c.id);
      if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    });
    el('cardSheet').classList.add('show');
  }
  function closeCard() { el('cardSheet').classList.remove('show'); }

  /* ---------- 라인업 ---------- */
  var L2 = { order: [], bench: [], start: [], bull: [], slot: -1, readOnly: false, pick: -1, pickKind: 'order' };
  /* 라인업 탭 바로 훈련·강화 (지시 56·57 · BUILD 2026-12-21.2) — 인라인 강화 패널 상태 */
  var LUENH = { id: '', pick: '', armed: false };
  function luActHTML(c) {
    if (!c || L2.readOnly) return '';
    var tlv = trainLv(c.id), tmx = trainMaxOf(c), tcost = trainNextCost(c.id);
    var elv = enhLv(c.id), eok = enhOkCard(c);
    var tFull = tlv >= tmx, eFull = elv >= ENH_MAX;
    return '<div class="lu-act">' +
      '<button type="button" data-lutrain="' + c.id + '"' + (tFull ? ' disabled' : '') +
        ' title="' + (tFull ? '훈련을 더 할 수 없어요' : '포인트 ' + tcost + 'P로 바로 훈련 (+' + TRAIN_UNIT + ')') + '">🎯 훈련 <b>' + tlv + '/' + tmx + '</b><i>' + (tFull ? '풀강' : tcost + 'P') + '</i></button>' +
      '<button type="button" class="enh" data-luenh="' + c.id + '"' + ((!eok || eFull) ? ' disabled' : '') +
        ' title="' + (eok ? (eFull ? '5강 풀강' : '바로 강화 — 능력치를 고르고 실행 (1회 ' + ENH_COST + 'P)') : '기본 13명 카드는 강화할 수 없어요') + '">🔨 강화 <b>' + elv + '/5</b><i>' + (eok ? (eFull ? '풀강' : ENH_COST + 'P') : '기본') + '</i></button>' +
      '</div>';
  }

  function openLineup2(readOnly) {
    if (!ready) return;
    L2.readOnly = !!readOnly;
    LUENH.id = ''; LUENH.armed = false;
    L2.order = currentOrder().map(function (s) { return { id: s.id, pos: s.pos }; });
    L2.bench = (state.lineup.bench || []).slice();
    L2.start = (state.lineup.start || []).slice();
    L2.bull = (state.lineup.bull || []).slice();
    L2.slot = -1;
    var box = el('lineup');
    if (box) {
      box.classList.add('show');
      if (!el('luEnh')) {
        var pe = doc.createElement('div');
        pe.id = 'luEnh'; pe.className = 'lu-enh';
        var ft = box.querySelector('.lu-ft');
        if (ft && ft.parentNode) ft.parentNode.insertBefore(pe, ft); else box.appendChild(pe);
      }
      ensureLuEnhHandlers();
    }
    var sub = el('luSub');
    if (sub) sub.textContent = L2.readOnly
      ? '경기 중에는 보기만 됩니다 · 타순은 경기 전에 정합니다'
      : '선수를 눌러 보유 카드로 바꾸고, ▲▼로 타순을 정하세요';
    var done = el('luDone'); if (done) done.style.display = L2.readOnly ? 'none' : '';
    var rst = el('luReset'); if (rst) rst.style.display = L2.readOnly ? 'none' : '';
    var hint = el('luHint');
    if (hint) hint.textContent = L2.readOnly
      ? '경기 중에는 보기만 됩니다 · 아래 벤치로 대타·수비 교체'
      : '보관함에 있는 카드만 배치할 수 있습니다 · 미획득 선수는 잠겨 있어요';
    renderLineup2();
    /* 경기 전 로스터 관리은 카드 라인업이 맡는다 — 벤치 띠는 경기 중에만 보인다 */
    var lb = el('luBench');
    if (lb) lb.style.display = L2.readOnly ? '' : 'none';
  }

  function rowHTML(it, i) {
    var c = byId(it.id);
    var v = c ? visOf(c) : { n: '-' };
    /* 경기 중에는 대타·수비 교체로 바뀐 실제 타자를 그대로 보여 준다 */
    var live = (typeof G !== 'undefined' && G.started && MY_TEAM.players[i]) ? MY_TEAM.players[i].n : '';
    var who = live || (c ? c.short : '—');
    var st = c ? statsOf(c).slice(0, 4).map(function (r) { return '<span>' + r[0].slice(0, 1) + ' <b>' + r[1] + '</b></span>'; }).join('') : '';
    return '<div class="lu-row g-' + (c ? c.g : 'B') + (L2.slot === i ? ' sel' : '') + '">' +
      '<div class="lu-mv"><button type="button" data-mv="-1"' + (L2.readOnly || i === 0 ? ' disabled' : '') + '>▲</button>' +
      '<button type="button" data-mv="1"' + (L2.readOnly || i === 8 ? ' disabled' : '') + '>▼</button></div>' +
      '<span class="lu-no">' + (i + 1) + '</span>' +
      '<button type="button" class="lu-pos' + (L2.slot === i ? ' pick' : '') + '" data-posrow="' + i + '">' + it.pos + '</button>' +
      '<button type="button" class="lu-who" data-who="' + i + '">' +
        '<span class="f">' + (c ? faceSVG(v) : '') + '</span>' +
        '<span class="t"><b>' + esc(who) + (c ? '<em class="ovrmini">' + ovrOf(c) + '</em>' : '') + '</b><i>' + (c ? esc(c.nm !== c.short ? c.nm : posLabel(c)) : '') + '</i></span>' +
      '</button>' +
      '<div class="lu-st">' + st + '</div>' +
      luActHTML(c) +
    '</div>';
  }

  /* 미니앱의 벤치 3명 띠 — 경기 중 대타·수비 교체 버튼을 그린다 */
  function syncBenchStrip() {
    if (typeof renderBenchStrip !== 'function' || typeof LU === 'undefined') return;
    LU.readOnly = L2.readOnly;
    LU.bench = MY_TEAM.bench.slice();
    LU.draft = MY_TEAM.players.map(function (p) { return { p: p, pos: p.pos }; });
    LU.bsel = -1;
    renderBenchStrip();
  }

  /* 후보·선발·불펜 한 줄 — 비어 있으면 눌러서 채운다 */
  function slotRow(kind, i, id, badge, posName) {
    var c = byId(id);
    var tags = '';
    if (c) {
      tags = statsOf(c).slice(0, 4).map(function (r) {
        return '<span>' + r[0].slice(0, 1) + ' <b>' + r[1] + '</b></span>';
      }).join('');
    }
    /* 선발 로테이션 — 이번 경기 선발 / 출전 가능 / 휴식 N경기 (좁은 칸에 맞춰 짧게) */
    var now = false, rotTxt = '', badgeTxt = badge;
    if (kind === 'start' && c) {
      var pick = rotationPick(L2.start.length ? L2.start : (state.lineup.start || []));
      /* 경기 중이면 실제 마운드의 투수를 '이번'으로 (경기 시작 때 미리 차감해 둔 휴식과 섞이지 않게) */
      var cur = inGameStarterId();
      now = cur ? (cur === id) : !!(pick && pick.id === id);
      var r = restOf(id);
      rotTxt = now ? ' · 이번 경기 선발' : (r ? ' · 휴식 ' + r + '경기' : ' · 출전 가능');
      badgeTxt = now ? '이번' : (r ? '휴식' + r : '가능');
    }
    return '<div class="lu-row bench g-' + (c ? c.g : 'B') + (c ? '' : ' empty') + (now ? ' now' : '') + '" data-slot="' + kind + ':' + i + '">' +
      '<div class="lu-mv"><span class="badge' + (kind === 'start' && c ? (now ? ' now' : (restOf(id) ? ' rest' : ' ok')) : '') + '">' + badgeTxt + '</span></div>' +
      '<span class="lu-no">' + (i + 1) + '</span>' +
      '<span class="lu-pos">' + (posName || (c ? naturalPos(c) : '–')) + '</span>' +
      '<div class="lu-who">' + (c ? '<span class="f">' + faceSVG(visOf(c)) + '</span>' : '') +
        '<span class="t"><b>' + (c ? esc(c.short) : '＋ 비어 있음') + (c ? '<em class="ovrmini">' + ovrOf(c) + '</em>' : '') + '</b>' +
        '<i>' + (c ? esc(posLabel(c)) + rotTxt : '눌러서 선수를 넣으세요') + '</i></span></div>' +
      '<div class="lu-st">' + tags + '</div>' +
      luActHTML(c) +
    '</div>';
  }

  /* 선발 섹션 머리말 — 이번 경기 선발과 휴식 상황 */
  function startSecText() {
    var ids = (L2.start && L2.start.length) ? L2.start : (state.lineup.start || []);
    var pick = rotationPick(ids);
    var cur = inGameStarterId();
    var curC = cur ? byId(cur) : null;
    if (cur && curC) {
      /* 경기 중 — 마운드의 투수와, 그가 마친 뒤 올라올 다음 선발을 함께 알린다 */
      return '선발 4명 · 이번 경기 <b>' + esc(curC.short) + '</b>' +
        (pick && pick.id !== cur ? ' · 다음 <b>' + esc((byId(pick.id) || {}).short || '') + '</b>' : '');
    }
    if (!pick) return '선발 4명 · 투수를 넣어 주세요';
    var c = byId(pick.id);
    var restN = ids.filter(function (id) { var x = byId(id); return x && x.kind === 'pit' && restOf(id) > 0; }).length;
    var t = '선발 4명 · 이번 경기 <b>' + esc(c ? c.short : '') + '</b>';
    if (pick.fallback) t += ' · 전원 휴식 → 남은 휴식이 가장 적은 투수';
    else if (restN) t += ' · 휴식 ' + restN + '명은 건넌다';
    return t;
  }
  function renderLineup2() {
    var box = el('luList');
    if (!box) return;
    var scroll0 = box.scrollTop || 0;
    var html = '<div class="lu-sec"><b>타순</b><span>타자 9명 · ▲▼ 순서, 수비 칩으로 자리 변경</span></div>';
    html += L2.order.map(rowHTML).join('');
    html += '<div class="lu-sec"><b>후보</b><span>벤치 3명 · 경기 중 대타·수비로 투입</span></div>';
    for (var i = 0; i < 3; i++) html += slotRow('bench', i, L2.bench[i], '후보');
    html += '<div class="lu-sec"><b>선발</b><span>' + startSecText() + '</span></div>';
    for (var j = 0; j < 4; j++) html += slotRow('start', j, L2.start[j], '선발', L2.start[j] ? 'P' : '–');
    html += '<div class="lu-sec"><b>불펜</b><span>불펜 4명 · 경기 중 불펜 버튼으로 교체</span></div>';
    for (var k = 0; k < 4; k++) html += slotRow('bull', k, L2.bull[k], '불펜', L2.bull[k] ? 'P' : '–');
    box.innerHTML = html;
    box.scrollTop = scroll0;
    bindLuRows(box);
    renderLuMap();
    syncBenchStrip();
    renderLuEnhPanel();
  }

  /* ---------- 라인업 탭 바로 훈련·강화 (지시 56·57) ----------
     기존 CardGame.train / enhance 로직을 그대로 쓴다 — 5강 달성 시 enhance 안에서
     BYBMission.onFive 가 불려 실골다 랜덤팩까지 그대로 지급된다. */
  function runLuTrain(id) {
    var res = train(id);
    if (!res.ok) { ctoast(res.why || '훈련하지 못했어요'); try { beep('out'); } catch (e) { } return; }
    var g = Object.keys(res.gain).map(function (k) { return statNm(k) + ' +' + res.gain[k]; }).join(' · ');
    ctoast(res.lv + '훈 완료! ' + g + ' (−' + res.cost + 'P)');
    try { beep('safe'); } catch (e) { }
    renderLineup2();
    try { refreshTeam(); } catch (e) { }
    updateCounters();
  }
  function syncL2FromState() {
    if (!state.lineup) return;
    L2.order = currentOrder().map(function (s) { return { id: s.id, pos: s.pos }; });
    L2.bench = (state.lineup.bench || []).slice();
    L2.start = (state.lineup.start || []).slice();
    L2.bull = (state.lineup.bull || []).slice();
  }
  function runLuEnhance() {
    var id = LUENH.id, pick = LUENH.pick, c = byId(id);
    if (!c) { LUENH.id = ''; renderLuEnhPanel(); return; }
    var res = enhance(id, pick);
    LUENH.armed = false;
    if (!res.ok) {
      ctoast(res.why || '강화하지 못했어요');
      if (res.needPick) renderLineup2(); else renderLuEnhPanel();
      return;
    }
    if (res.win) {
      ctoast('강화 성공! +' + res.lv + '강 · ' + statNm(res.stat) + ' +' + res.gain + ' (−' + res.cost + 'P)');
      try { banner('강화 성공', '+' + res.lv + '강 · ' + statNm(res.stat) + ' +' + res.gain); beep('hr'); } catch (e) { }
      if (res.lv >= ENH_MAX) LUENH.id = '';
      renderLineup2();
      try { refreshTeam(); } catch (e) { }
      updateCounters();
      return;
    }
    try { beep('out'); } catch (e) { }
    try { banner('강화 실패 · 카드 삭제', res.name + (res.deleted ? ' 카드를 잃었습니다' : ' 1장 삭제 (×' + res.left + ' 남음)'), 'warn'); } catch (e) { }
    ctoast('강화 실패 · ' + res.name + (res.deleted ? ' 카드가 삭제됐어요' : ' 1장 삭제 (×' + res.left + ' 남음)'));
    if (res.deleted) { LUENH.id = ''; syncL2FromState(); }
    renderLineup2();
    try { refreshTeam(); } catch (e) { }
    updateCounters();
  }
  function renderLuEnhPanel() {
    var p = el('luEnh');
    if (!p) return;
    var c = LUENH.id ? byId(LUENH.id) : null;
    if (!c || !owned(c.id) || L2.readOnly) { LUENH.id = ''; LUENH.armed = false; p.classList.remove('show'); p.innerHTML = ''; return; }
    var elv = enhLv(c.id), pool = enhPoolOf(c), eadd = enhAdd(c.id);
    if (pool.indexOf(LUENH.pick) < 0) LUENH.pick = pool[0];
    var adm = isAdminNow();
    var picks = pool.map(function (k) {
      return '<button type="button" data-lupick="' + k + '"' + (k === LUENH.pick ? ' class="on"' : '') + '>' + statNm(k) + ' +' + ENH_ADD + (eadd[k] ? ' <em>+' + eadd[k] + '</em>' : '') + '</button>';
    }).join('');
    p.innerHTML =
      '<div class="lu-enh-hd"><b>' + esc(c.short) + ' 강화</b><span>+' + elv + '강 / +' + ENH_MAX + (elv ? ' · 능력치 +' + enhSum(c.id) : '') + '</span><button type="button" id="luEnhClose" aria-label="닫기">✕</button></div>' +
      '<div class="lu-enh-pick">' + picks + '</div>' +
      '<div class="lu-enh-msg">' + (adm
        ? '🛡️ 관리자 계정 · 실패 없이 <b>무조건 성공</b>'
        : '⚠ 실패하면 이 카드가 삭제됩니다 · 다음 성공 확률 <b>' + Math.round(enhPct(c.id) * 100) + '%</b>') +
        ' · 1회 ' + ENH_COST + 'P · 내 포인트 <b>' + pointsOf().toLocaleString('ko-KR') + 'P</b></div>' +
      (LUENH.armed
        ? '<div class="lu-enh-conf">' + (adm ? '강화할까요?' : '실패하면 <b>' + esc(c.short) + '</b> 카드가 삭제됩니다. 정말 강화할까요?') + '</div>' +
          '<div class="lu-enh-btns"><button type="button" class="go" id="luEnhGo">강화 실행 · ' + ENH_COST + 'P</button><button type="button" class="gh" id="luEnhNo">취소</button></div>'
        : '<div class="lu-enh-btns"><button type="button" class="go" id="luEnhGo">강화하기 · ' + ENH_COST + 'P</button><button type="button" class="gh" id="luEnhClose2">닫기</button></div>');
    p.classList.add('show');
  }
  function openLuEnh(id) {
    var c = byId(id);
    if (!c || !owned(id)) { ctoast('보유한 카드만 강화할 수 있어요'); return; }
    if (!enhOkCard(c)) { ctoast('기본 13명 카드는 강화할 수 없어요 — 뽑기에서 얻은 카드부터'); return; }
    if (enhLv(id) >= ENH_MAX) { ctoast('이미 5강 풀강이에요 (최대 +5강)'); return; }
    LUENH.id = id; LUENH.pick = enhPoolOf(c)[0]; LUENH.armed = false;
    var p = el('luEnh');
    if (p) p.classList.add('show');
    renderLuEnhPanel();
    try { beep('catch'); } catch (e) { }
  }
  function ensureLuEnhHandlers() {
    var p = el('luEnh');
    if (!p || p.dataset.bound) return;
    p.dataset.bound = '1';
    p.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b || !LUENH.id) return;
      var pk = b.getAttribute('data-lupick');
      if (pk) { LUENH.pick = pk; LUENH.armed = false; renderLuEnhPanel(); return; }
      if (b.id === 'luEnhClose' || b.id === 'luEnhClose2') { LUENH.id = ''; LUENH.armed = false; renderLuEnhPanel(); return; }
      if (b.id === 'luEnhNo') { LUENH.armed = false; renderLuEnhPanel(); return; }
      if (b.id === 'luEnhGo') {
        if (!LUENH.pick) { ctoast('강화할 능력치를 먼저 골라 주세요'); return; }
        if (!LUENH.armed) {
          if (pointsOf() < ENH_COST) { ctoast('포인트가 부족해요 · ' + (ENH_COST - pointsOf()) + 'P 더 필요'); return; }
          LUENH.armed = true; renderLuEnhPanel(); return;
        }
        runLuEnhance();
      }
    });
  }

  function bindLuRows(box) {
    Array.prototype.forEach.call(box.querySelectorAll('[data-mv]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        var row = b.closest('.lu-row');
        var all = Array.prototype.slice.call(box.querySelectorAll('.lu-row:not(.bench)'));
        var i = all.indexOf(row);
        var j = i + parseInt(b.getAttribute('data-mv'), 10);
        if (i < 0 || j < 0 || j > 8) return;
        var t = L2.order[i]; L2.order[i] = L2.order[j]; L2.order[j] = t;
        L2.slot = j;
        renderLineup2();
        try { beep('catch'); } catch (e) { }
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-who]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) { ctoast('경기 중에는 라인업을 바꿀 수 없어요'); return; }
        var i = parseInt(b.getAttribute('data-who'), 10);
        L2.slot = i;
        openPick(i);
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-slot]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) { ctoast('경기 중에는 라인업을 바꿀 수 없어요'); return; }
        var v = (b.getAttribute('data-slot') || '').split(':');
        openPick(v[0], parseInt(v[1], 10) || 0);
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-posrow]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        openPosMenu(parseInt(b.getAttribute('data-posrow'), 10));
      });
    });
    /* 지시 56·57 — 라인업 탭에서 바로 훈련·강화 */
    Array.prototype.forEach.call(box.querySelectorAll('[data-lutrain]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        var id = b.getAttribute('data-lutrain');
        if (id) runLuTrain(id);
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-luenh]'), function (b) {
      b.addEventListener('click', function () {
        if (L2.readOnly) return;
        var id = b.getAttribute('data-luenh');
        if (id) openLuEnh(id);
      });
    });
  }

  function renderLuMap() {
    var box = el('luMap');
    if (!box) return;
    var SPOT = { LF: [12, 34], CF: [50, 20], RF: [88, 34], '3B': [30, 66], SS: [43, 57], '2B': [57, 57], '1B': [70, 66], P: [50, 72], C: [50, 87] };
    var s = '<svg viewBox="0 0 100 100" preserveAspectRatio="none">' +
      '<path d="M50 92 L71 69 L50 52 L29 69 Z" fill="rgba(255,255,255,.10)" stroke="rgba(255,255,255,.55)" stroke-width="0.7"/>' +
      '<path d="M50 92 L50 69" stroke="rgba(255,255,255,.20)" stroke-width="0.6"/>' +
      '<circle cx="50" cy="92" r="1.6" fill="#fff8e3"/>' +
      '<circle cx="50" cy="70" r="2.0" fill="rgba(190,150,100,.65)"/></svg>';
    L2.order.forEach(function (it) {
      var q = SPOT[it.pos];
      var c = byId(it.id);
      if (!q || !c) return;
      s += '<div class="lu-chip' + (it.pos === 'P' ? ' pit' : it.pos === 'C' ? ' arm' : '') + '" style="left:' + q[0] + '%;top:' + q[1] + '%">' +
        '<i>' + it.pos + '</i><b>' + esc(c.short) + '</b></div>';
    });
    box.innerHTML = s;
  }

  /* 포지션 바꾸기 */
  function openPosMenu(i) {
    closePosMenu();
    var it = L2.order[i];
    var c = byId(it.id);
    var isPit = c && c.kind === 'pit';
    var menu = doc.createElement('div');
    menu.className = 'posmenu';
    menu.id = 'posMenu';
    var btns = (isPit ? ['P'] : FIELD_POS).map(function (p) {
      var taken = L2.order.some(function (s, k) { return k !== i && s.pos === p; });
      return '<button type="button" data-p="' + p + '"' + (p === it.pos ? ' class="on"' : '') + '>' + p + (taken ? '<i>↔</i>' : '') + '</button>';
    }).join('');
    menu.innerHTML = '<div class="pm-hd">' + (c ? esc(c.short) : '') + ' 포지션</div><div class="pm-row">' + btns + '</div>' +
      '<button type="button" class="pm-x" data-x="1">취소</button>';
    el('lineup').appendChild(menu);
    menu.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button') : null;
      if (!b) return;
      if (b.getAttribute('data-x')) { closePosMenu(); return; }
      var p = b.getAttribute('data-p');
      if (!p) return;
      var other = -1;
      L2.order.forEach(function (s, k) { if (k !== i && s.pos === p) other = k; });
      if (other >= 0) { L2.order[other].pos = it.pos; }
      it.pos = p;
      L2.slot = i;
      closePosMenu();
      renderLineup2();
      try { beep('catch'); } catch (e) { }
    });
  }
  function closePosMenu() {
    var m = el('posMenu');
    if (m && m.parentNode) m.parentNode.removeChild(m);
  }

  /* 선수 선택 시트 — 타순 자리 / 후보 / 선발 / 불펜 모두 여기서 고른다 */
  function openPick(kindOrIdx, idx) {
    var kind = (typeof kindOrIdx === 'string') ? kindOrIdx : 'order';
    var slotIdx = (typeof kindOrIdx === 'string') ? (idx || 0) : kindOrIdx;
    L2.pickKind = kind;
    L2.pick = slotIdx;
    var wantPit = (kind === 'start' || kind === 'bull');
    var pos = (kind === 'order' && L2.order[slotIdx]) ? L2.order[slotIdx].pos : '';
    var list = CARDS.filter(function (c) { return c.kind === (wantPit ? 'pit' : 'bat') && owned(c.id) > 0; });
    list.sort(function (a, b) {
      var an = (pos && a.pos === pos) ? 0 : 1, bn = (pos && b.pos === pos) ? 0 : 1;
      if (an !== bn) return an - bn;
      if (a.g !== b.g) return GRADE[b.g].order - GRADE[a.g].order;
      return a.nm.localeCompare(b.nm);
    });
    var curId = kind === 'order' ? (L2.order[slotIdx] ? (L2.order[slotIdx].id || '') : '')
      : kind === 'bench' ? (L2.bench[slotIdx] || '')
      : kind === 'start' ? (L2.start[slotIdx] || '') : (L2.bull[slotIdx] || '');
    function whereUsed(id) {
      var i = L2.order.findIndex(function (s) { return s.id === id; });
      if (i >= 0) return '타순 ' + (i + 1) + '번';
      if (L2.bench.indexOf(id) >= 0) return '후보';
      if (L2.start.indexOf(id) >= 0) return '선발';
      if (L2.bull.indexOf(id) >= 0) return '불펜';
      return '';
    }
    var html = list.map(function (c) {
      var used = whereUsed(c.id);
      var cur = c.id === curId;
      return '<button type="button" class="pick-row g-' + c.g + (cur ? ' cur' : '') + (used && !cur ? ' used' : '') + '" data-pick="' + c.id + '">' +
        '<span class="f">' + faceSVG(visOf(c)) + '</span>' +
        '<span class="t"><b>' + esc(c.short) + '</b><i>' + esc(c.nm) + ' · ' + esc(posLabel(c)) + '</i></span>' +
        '<span class="st"><span class="ovr">' + ovrOf(c) + '</span>' + miniStats(c) + (cur ? '<em>지금 배치</em>' : used ? '<em>' + used + '</em>' : '<em>보유</em>') + '</span>' +
      '</button>';
    }).join('');
    var titles = { order: (pos || '타순') + ' 자리 선수', bench: '후보 선수', start: '선발 투수', bull: '불펜 투수' };
    el('pickTitle').textContent = titles[kind] || '선수';
    el('pickSub').textContent = '보유 ' + list.length + '명 · 미획득 선수는 나오지 않아요';
    if (curId) {
      html = '<button type="button" class="pick-row clear" data-clear="1"><span class="t"><b>이 자리 비우기</b>' +
        '<i>지금 넣은 선수를 빼고 빈자리로 둡니다</i></span></button>' + html;
    }
    el('pickList').innerHTML = html || '<div class="rank-empty">이 자리에 넣을 보유 선수가 없어요.<br>카드 뽑기로 선수를 모아 보세요.</div>';
    el('pickSheet').classList.add('show');
    Array.prototype.forEach.call(el('pickList').querySelectorAll('[data-pick]'), function (b) {
      b.addEventListener('click', function () {
        assignSlot(kind, slotIdx, b.getAttribute('data-pick'));
        closePick();
      });
    });
    var clr = el('pickList').querySelector('[data-clear]');
    if (clr) clr.addEventListener('click', function () { assignSlot(kind, slotIdx, ''); closePick(); });
  }

  /* 자리별 배치 — 이미 다른 자리에 있던 선수는 서로 자리를 맞바꾼다 */
  function assignSlot(kind, i, id) {
    if (L2.readOnly) return false;
    var c = id ? byId(id) : null;
    if (id && (!c || !owned(id))) { ctoast('아직 획득하지 못한 선수입니다'); return false; }
    if (kind === 'order') {
      if (!c) return false;
      return assignCard(i, id);
    }
    var arr = kind === 'bench' ? L2.bench : kind === 'start' ? L2.start : L2.bull;
    var wantPit = (kind === 'start' || kind === 'bull');
    if (c && c.kind !== (wantPit ? 'pit' : 'bat')) {
      ctoast(wantPit ? '투수 카드만 넣을 수 있어요' : '타자 카드만 넣을 수 있어요');
      return false;
    }
    var prev = arr[i] || '';
    if (id) {
      /* 이미 같은 목록의 다른 자리에 있으면 자리를 바꾼다 */
      var same = arr.indexOf(id);
      if (same >= 0 && same !== i) arr[same] = prev;
      /* 다른 목록(타순·후보·선발·불펜)에 있으면 그 자리를 비우고 가져온다 */
      var oi = L2.order.findIndex(function (s) { return s.id === id; });
      if (kind === 'bench' && oi >= 0) { if (prev) L2.order[oi].id = prev; else L2.order[oi].id = ''; }
      if (kind !== 'bench' && L2.bench.indexOf(id) >= 0) { L2.bench[L2.bench.indexOf(id)] = ''; }
      if (kind !== 'start' && L2.start.indexOf(id) >= 0) { L2.start[L2.start.indexOf(id)] = prev || ''; }
      if (kind !== 'bull' && L2.bull.indexOf(id) >= 0) { L2.bull[L2.bull.indexOf(id)] = prev || ''; }
    }
    arr[i] = id || '';
    renderLineup2();
    try { beep('catch'); } catch (e) { }
    return true;
  }
  function closePick() { el('pickSheet').classList.remove('show'); }

  /* 보유 카드만 배치 — 미획득/타입 불일치는 거부 */
  function assignCard(slotIdx, id) {
    if (L2.readOnly) return false;
    var c = byId(id);
    if (!c || !owned(id)) { ctoast('아직 획득하지 못한 선수입니다'); return false; }
    if (slotIdx < 0 || slotIdx > 8) return false;
    var pos = L2.order[slotIdx].pos;
    if (pos === 'P' ? c.kind !== 'pit' : c.kind !== 'bat') { ctoast('이 자리에는 ' + (pos === 'P' ? '투수' : '타자') + ' 카드만 넣을 수 있어요'); return false; }
    var from = -1;
    L2.order.forEach(function (s, k) { if (s.id === id) from = k; });
    if (from >= 0 && from !== slotIdx) {
      L2.order[from].id = L2.order[slotIdx].id;      // 이미 배치된 카드는 서로 자리를 바꾼다
    }
    L2.order[slotIdx].id = id;
    L2.slot = slotIdx;
    renderLineup2();
    try { beep('catch'); } catch (e) { }
    return true;
  }

  function applyLineup2() {
    if (L2.readOnly) { closeLineup(); return; }
    var clean = sanitizeLineup({ order: L2.order, bench: L2.bench, start: L2.start, bull: L2.bull });
    if (!clean) { ctoast('라인업을 다시 확인해 주세요'); return; }
    state.lineup = clean;
    saveLocal();
    emit();
    refreshTeam();
    closeLineup();
    G.idx.A = 0;
    var first = byId(state.lineup.order[0].id);
    var pit = byId(state.lineup.start[0]);
    try {
      banner('라인업 적용', '1번 ' + (first ? first.short : '-') + ' · 선발 ' + (pit ? pit.short : '-'));
      beep('safe');
    } catch (e) { }
  }

  function resetLineup2() {
    L2.order = defaultLineup().order.map(function (s) { return { id: s.id, pos: s.pos }; });
    L2.slot = -1;
    renderLineup2();
    try { beep('catch'); } catch (e) { }
  }

  /* 보관함 상세 → 라인업: 그 선수의 원래 포지션 자리를 바로 열어 준다 */
  function goLineupFor(c) {
    closeCard(); closeColl();
    openLineup2(false);
    var idx = -1;
    if (c.kind === 'pit') {
      idx = L2.order.findIndex(function (s) { return s.pos === 'P'; });
    } else {
      idx = L2.order.findIndex(function (s) { return s.pos === c.pos; });
      if (idx < 0) idx = L2.order.findIndex(function (s) { return s.pos !== 'P'; });
    }
    if (idx < 0) idx = 0;
    L2.slot = idx;
    renderLineup2();
    openPick(idx);
  }

  /* ---------- 카드 뽑기 ---------- */
  var packBusy = false;

  function openPacks() {
    updateCounters();
    el('packRes').textContent = '';
    el('packRes').className = 'pack-res';
    el('packStage').innerHTML = '<div class="pack" id="packObj"><b>BACKYARD</b><span>PLAYER CARD</span></div>';
    var guest = !state.signedIn;
    var gbox = el('packGuest');
    if (gbox) gbox.hidden = !guest;
    renderPackTypes();
    if (el('packOpen')) {
      el('packOpen').disabled = false;
      el('packOpen').textContent = packGoLabel();
    }
    el('packSheet').classList.add('show');
  }

  /* 팩 종류 선택 줄 — 브론즈 / 브론즈·실버 / 브론즈·실버·골드 */
  function renderPackTypes() {
    var box = el('packTypes');
    if (!box) return;
    var sel = currentPackType();
    box.innerHTML = PACK_ORDER.map(function (t) {
      var n = state.packsBy[t] | 0;
      return '<button type="button" class="ptype p-' + t + (t === sel ? ' on' : '') + (n ? '' : ' off') + '" data-t="' + t + '" title="' + PACKS[t].nm + '">' +
        '<b>' + PACKS[t].tag + '</b><i>' + n + '</i><em>' + PACKS[t].note + '</em></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-t]'), function (b) {
      b.addEventListener('click', function () {
        state.packSel = b.getAttribute('data-t');
        saveLocal();
        renderPackTypes();
        var o = el('packOpen');
        if (o && state.signedIn) o.textContent = packGoLabel();
      });
    });
  }
  /* 열기 버튼 문구 — 고른 팩의 남은 개수를 보여 준다 */
  function packGoLabel() {
    if (!state.signedIn) return '로그인하고 뽑기';
    if (state.packs <= 0) return '팩이 없어요';
    var t = currentPackType();
    return PACKS[t].tag + ' 열기';
  }

  /* 팩 등급 — 팩마다 확률표가 다르다 (골드 팩에만 골드 15%) */
  function rollGrade(pack) {
    var r = Math.random(), acc = 0;
    var g = pack.grades;
    for (var i = 0; i < g.length; i++) {
      acc += g[i][1];
      if (r < acc) return g[i][0];
    }
    return g[g.length - 1][0];
  }

  function drawOne() {
    if (!state.signedIn) return null;
    var type = currentPackType();
    if ((state.packsBy[type] | 0) <= 0) return null;
    var pack = PACKS[type];
    var grade = rollGrade(pack);
    var pool = POOL[grade];
    var card = pool[Math.floor(Math.random() * pool.length)];
    /* 📢 공고 보상 다이아 팩 — 이 팩에서만 Buehrle 확정 (2026-12-11.10) */
    var forced = takeBuehrle(type);
    if (forced) card = forced;
    state.packsBy[type] -= 1;
    syncPacks();
    var before = owned(card.id);
    state.owned[card.id] = before + 1;
    saveLocal();
    emit();
    updateCounters();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    return { card: card, dup: before > 0, count: before + 1, pack: type };
  }

  function openPackAnim() {
    if (packBusy) return;
    if (!state.signedIn) {
      var gb = el('packGuest');
      if (gb) gb.hidden = false;
      el('packRes').className = 'pack-res none';
      el('packRes').textContent = '카드팩은 로그인한 계정에서만 열 수 있어요 · 3초 가입';
      return;
    }
    if (state.packs <= 0) {
      el('packRes').className = 'pack-res none';
      el('packRes').textContent = '보유한 팩이 없어요 · 경기에서 이기면 난이도별 팩을, 매일 접속하면 브론즈·실버 팩을 받습니다';
      return;
    }
    /* 선택팩은 뽑기 대신 '선수 고르기' 화면을 연다 */
    if (PACKS[currentPackType()] && PACKS[currentPackType()].choice) { openChoice(currentPackType()); return; }
    packBusy = true;
    el('packOpen').disabled = true;
    el('packRes').textContent = '';
    el('packRes').className = 'pack-res';
    var stage = el('packStage');
    stage.innerHTML = '<div class="pack" id="packObj"><b>BACKYARD</b><span>PLAYER CARD</span></div>';
    stage.classList.add('opening');
    setTimeout(function () {
      var res = drawOne();
      stage.classList.remove('opening');
      if (!res) { packBusy = false; el('packOpen').disabled = false; return; }
      var c = res.card;
      stage.innerHTML = '<div class="cardout g-' + c.g + '">' +
        '<div class="big">' + faceSVG(visOf(c)) + '</div>' +
        '<div class="nm">' + esc(c.short) + ' <u class="ovrbadge g-' + c.g + '">OVR ' + ovrOf(c) + '</u></div>' +
        '<div class="sub">' + gradeName(c.g) + ' · ' + esc(posLabel(c)) + ' · ' + PACKS[res.pack || 'silver'].nm + '</div>' +
        '<div class="st">' + miniStats(c) + ' · 수 <b>' + c.fld + '</b></div>' +
        '</div>';
      var r = el('packRes');
      r.className = 'pack-res' + (res.dup ? ' dup' : '');
      r.innerHTML = res.dup
        ? '<b>' + esc(c.short) + '</b> 중복 카드 · 보관함 ×' + res.count + '<br>이미 가진 선수라 수량만 늘었어요'
        : '<b>' + esc(c.short) + '</b> 새로 영입! <br>보관함에서 라인업에 넣어 보세요';
      try { beep(res.dup ? 'catch' : 'safe'); } catch (e) { }
      packBusy = false;
      el('packOpen').disabled = false;
      el('packOpen').textContent = packGoLabel();
      renderPackTypes();
      if (!res.dup && GRADE[c.g] && GRADE[c.g].order >= 3) { try { banner(gradeName(c.g) + ' 카드!', c.nm); } catch (e) { } }
    }, 880);
  }

  /* ============================================================
     선택팩 — 등급 안에서 원하는 선수 1명을 직접 고른다
     ============================================================ */
  var choiceType = '', choiceKind = 'all';
  function gradeNameOf(g) { return gradeName(g); }
  function openChoice(type) {
    var pack = PACKS[type];
    if (!pack || !pack.choice) return;
    if ((state.packsBy[type] | 0) <= 0) return;
    choiceType = type;
    choiceKind = 'all';
    renderChoice(pack);
  }
  function renderChoice(pack) {
    var sh = ensureChoiceSheet();
    if (!sh) return;
    var grade = pack.choice;
    var pool = POOL[grade].filter(function (c) { return choiceKind === 'all' || c.kind === choiceKind; });
    pool.sort(function (a, b) {
      var oa = owned(a.id) ? 1 : 0, ob = owned(b.id) ? 1 : 0;
      if (oa !== ob) return oa - ob;              // 없는 선수를 먼저
      return ovrOf(b) - ovrOf(a);
    });
    var title = el('choiceTitle'), sub = el('choiceSub'), list = el('choiceList');
    if (title) title.textContent = pack.nm;
    if (sub) sub.textContent = '원하는 선수 1명 · 남은 팩 ' + (state.packsBy[choiceType] | 0) + '개';
    if (!list) return;
    var h = '<div class="choice-tabs">' +
      [['all', '전체'], ['bat', '타자'], ['pit', '투수']].map(function (x) {
        return '<button type="button" data-k="' + x[0] + '"' + (choiceKind === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>';
      }).join('') + '</div>';
    pool.forEach(function (c) {
      var n = owned(c.id);
      h += '<button type="button" class="choice-row g-' + c.g + '" data-id="' + esc(c.id) + '">' +
        '<i class="g-' + c.g + '">' + gradeNameOf(c.g) + '</i>' +
        '<b>' + esc(c.short || c.nm) + '</b>' +
        '<em>' + esc(posLabel(c)) + '</em>' +
        '<u>OVR ' + ovrOf(c) + '</u>' +
        '<s>' + (n ? '보유 ×' + n : '미보유') + '</s></button>';
    });
    list.innerHTML = h;
    Array.prototype.forEach.call(list.querySelectorAll('.choice-tabs button'), function (b) {
      b.addEventListener('click', function () { choiceKind = b.getAttribute('data-k'); renderChoice(pack); });
    });
    Array.prototype.forEach.call(list.querySelectorAll('.choice-row'), function (b) {
      b.addEventListener('click', function () { grantChoice(choiceType, b.getAttribute('data-id')); });
    });
    sh.classList.add('show');
  }
  /* 선택 화면은 뽑기 시트 위에 뜨는 별도 시트로 — 팩 그림 위에 겹치지 않는다 */
  function ensureChoiceSheet() {
    var s = el('choiceSheet');
    if (s) return s;
    s = document.createElement('div');
    s.className = 'sheet';
    s.id = 'choiceSheet';
    s.setAttribute('role', 'dialog');
    s.innerHTML = '<div class="sheet-card"><div class="sh-hd"><b id="choiceTitle">선수 선택</b>' +
      '<span class="sh-sub" id="choiceSub"></span>' +
      '<button class="sh-x" id="choiceX" type="button" aria-label="닫기">✕</button></div>' +
      '<div class="choice-list" id="choiceList"></div></div>';
    document.body.appendChild(s);
    var x = s.querySelector('#choiceX');
    if (x) x.addEventListener('click', function () { s.classList.remove('show'); });
    return s;
  }
  function grantChoice(type, id) {
    var pack = PACKS[type];
    if (!pack || !pack.choice) return null;
    if ((state.packsBy[type] | 0) <= 0) return null;
    var c = null;
    for (var i = 0; i < CARDS.length; i++) if (CARDS[i].id === id) { c = CARDS[i]; break; }
    if (!c) return null;
    state.packsBy[type] -= 1;
    syncPacks();
    var before = owned(c.id);
    state.owned[c.id] = before + 1;
    saveLocal();
    emit();
    updateCounters();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    var stage = el('packStage'), res = el('packRes');
    if (stage) {
      stage.innerHTML = '<div class="cardout g-' + c.g + '">' +
        '<div class="big">' + faceSVG(visOf(c)) + '</div>' +
        '<div class="nm">' + esc(c.short) + ' <u class="ovrbadge g-' + c.g + '">OVR ' + ovrOf(c) + '</u></div>' +
        '<div class="sub">' + gradeName(c.g) + ' · ' + esc(posLabel(c)) + ' · ' + esc(pack.nm) + '</div>' +
        '<div class="st">' + miniStats(c) + ' · 수 <b>' + c.fld + '</b></div>' +
        '</div>';
    }
    var cs = el('choiceSheet');
    if (cs) cs.classList.remove('show');
    if (res) {
      res.className = 'pack-res' + (before ? ' dup' : '');
      res.innerHTML = before
        ? '<b>' + esc(c.short) + '</b> 중복 카드 · 보관함 ×' + (before + 1) + '<br>이미 가진 선수라 수량만 늘었어요'
        : '<b>' + esc(c.short) + '</b> 영입 완료! <br>보관함에서 라인업에 넣어 보세요';
    }
    try { beep(before ? 'catch' : 'safe'); } catch (e) { }
    renderPackTypes();
    var o = el('packOpen');
    if (o) { o.disabled = false; o.textContent = packGoLabel(); }
    /* 같은 종류의 선택팩이 더 남았으면 다시 고를 수 있게 이어서 보여 준다 */
    if ((state.packsBy[type] | 0) > 0) setTimeout(function () { if (el('packSheet') && el('packSheet').classList.contains('show')) openChoice(type); }, 1600);
    return { card: c, dup: !!before, count: before + 1, pack: type };
  }

  /* ============================================================
     6. 게임 본편 연결
     ============================================================ */
  function hookGame() {
    /* 라인업 저장/불러오기는 카드 라인업이 대신한다 */
    var prevLineupSave = W.lineupSave;
    W.lineupSave = function () {
      if (ready) saveLocal();
      if (typeof prevLineupSave === 'function') { try { prevLineupSave.apply(this, arguments); } catch (e) { } }
      emit();
    };
    W.lineupLoad = function () { if (ready) applyTeam(); };
    W.openLineup = openLineup2;
    W.renderLineup = renderLineup2;
    W.renderLineupMap = renderLuMap;
    W.applyLineup = applyLineup2;
    W.resetLineup = resetLineup2;

    /* 경기 시작 때 kid 로스터로 되돌린 뒤, 카드 라인업이 있으면 다시 카드 선수로 채린다
       (미니앱의 resetRosters는 대타·수비 교체를 다음 경기로 넘기지 않기 위한 것) */
    /* ---------- 선발 로테이션 (경기 시작 때 선발 확정 · 종료 시 3경기 휴식) ---------- */
    var pendingStarter = '';       /* 이번 경기에 실제로 등판한 우리 선발 카드 ID */
    var pendingRotLine = '';       /* 결과 판에 붙일 로테이션 줄 */
    var pendingToken = '';         /* 이번 판의 로테이션 소모 표식 */
    function startRotation() {
      /* 일반 CPU 경기에서만 로테이션을 돌린다 — 실시간 대전·랭킹 마스터·유저 덱 대전 제외 */
      if (!rotNorm()) { pendingStarter = ''; pendingToken = ''; return; }
      var p = MY_TEAM.staff && MY_TEAM.staff.start && MY_TEAM.staff.start[0];
      pendingStarter = p ? p.cardId : '';
      if (!pendingStarter) return;
      pendingToken = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      var pick = MY_TEAM.rotPick;
      var restTxt = (state.lineup.start || []).filter(function (id) {
        var c = byId(id); return c && c.kind === 'pit' && restOf(id) > 0;
      }).map(function (id) { return byId(id).short + ' 휴식 ' + restOf(id) + '경기'; }).join(' · ');
      var sub = (pick && pick.fallback)
        ? '선발 전원 휴식 — 남은 휴식이 가장 적은 투수 임시 등판' + (restTxt ? ' (' + restTxt + ')' : '')
        : (restTxt ? '휴식 중: ' + restTxt : '출전 가능한 다음 로테이션 투수');
      /* 경기 시작 안내(조작 팁)가 먼저 뜨므로 살짝 뒤에 알린다 */
      setTimeout(function () {
        try { banner('선발 로테이션', p.n + ' 등판 · ' + sub); } catch (e) { }
      }, 2400);
      setTimeout(function () {
        try { say('구치', '오늘 선발은 ' + p.n + '입니다.' + (restTxt ? ' (' + restTxt + ')' : ''), 'warn'); } catch (e) { }
      }, 3000);
      /* 이 판의 로테이션 소모 — 경기 도중 나가도 차감이 남는다 (BUILD 2026-12-10.9) */
      try { chargeRotation(pendingStarter, pendingToken); } catch (e) { }
    }
    function endRotation() {
      if (!pendingStarter) return;
      /* BUILD 2026-12-21.2 — 경기 시작 때 이미 선발 차감을 했든 아니든,
         종료 때 finishGame 으로 나머지 투수의 휴식을 1경기씩 회복한다 (선발은 3경기 유지) */
      var res = finishGame(pendingStarter);
      pendingStarter = ''; pendingToken = '';
      if (!res.rest) return;
      pendingRotLine = '선발 로테이션 · ' + res.name + ' 다음 ' + res.rest + '경기 휴식';
      setTimeout(function () {
        try { say('구치', res.name + '은 오늘 등판을 마쳤습니다. 다음 ' + res.rest + '경기 동안 선발로 나오지 않습니다.'); } catch (e) { }
      }, 800);
    }

    var baseResetRosters = W.resetRosters;
    if (typeof baseResetRosters === 'function') {
      W.resetRosters = function () {
        var r = baseResetRosters.apply(this, arguments);
        if (ready) {
          try { applyTeam(); } catch (e) { }
          try { applyOpponent(typeof G !== 'undefined' ? G.diff : 1); } catch (e) { }
          try { startRotation(); } catch (e) { }
        }
        return r;
      };
    }

    /* 경기 보상: 1판 = 랜덤팩 1개, 승리 시 +1 */
    var pendingRewardLine = '';
    var baseSaveRecord = W.saveRecord;
    W.saveRecord = function (win, tie) {
      var r = typeof baseSaveRecord === 'function' ? baseSaveRecord.apply(this, arguments) : undefined;
      if (!ready) return r;
      /* 선발 로테이션 정산 — 오늘 등판한 선발은 다음 3경기 휴식 */
      try { endRotation(); } catch (e) { }
      if (!state.signedIn) {                       /* 게스트는 팩 보상 없음 */
        try { ctoast('로그인하면 경기 보상 카드팩을 받아요'); } catch (e) { }
        pendingRewardLine = '카드 보상은 로그인 계정에서 받을 수 있어요';
        return r;
      }
      var n = 1 + (win ? 1 : 0);
      /* 난이도별 승리 보상 — 이기면 그 난이도의 팩 1개, 지거나 비기면 보상 없음 */
      if (!win) {
        pendingRewardLine = tie ? '무승부 · 보상 팩 없음' : '패배 · 보상 팩 없음';
        return r;
      }
      var ptype = difficultyPack(typeof G !== 'undefined' ? (G.diff | 0) : 1);
      addPack(ptype, 1);
      saveLocal();
      emit();
      updateCounters();
      try {
        pendingRewardLine = '승리 보상 · ' + PACKS[ptype].nm + ' +1 (' + PACKS[ptype].note + ')';
        ctoast(PACKS[ptype].nm + ' +1 · 카드 뽑기에서 열어 보세요');
      } catch (e) { }
      return r;
    };
    /* saveRecord 가 결과 판보다 먼저 돌기 때문에, 판이 그려진 뒤에 보상 줄을 붙인다 */
    var baseShowOver = W.showOverPanel;
    if (typeof baseShowOver === 'function') {
      W.showOverPanel = function () {
        var r = baseShowOver.apply(this, arguments);
        try {
          if (pendingRewardLine) {
            var ol = el('overLines');
            if (ol) {
              /* 지난 판의 보상 줄이 남아 있으면 지우고 이번 판 보상만 보여 준다 */
              Array.prototype.forEach.call(ol.querySelectorAll('.cardrw'), function (n) {
                if (n.parentNode) n.parentNode.removeChild(n);
              });
              var s = doc.createElement('span');
              s.className = 'cardrw';
              s.textContent = pendingRewardLine;
              ol.appendChild(s);
            }
            pendingRewardLine = '';
          }
          if (pendingRotLine) {
            var ol2 = el('overLines');
            if (ol2) {
              var s2 = doc.createElement('span');
              s2.className = 'cardrw rot';
              s2.textContent = pendingRotLine;
              ol2.appendChild(s2);
            }
            pendingRotLine = '';
          }
        } catch (e) { }
        return r;
      };
    }

    /* 불펜: 라인업 밖 보유 투수 3명을 목록 맨 위에 추가
       — 단, index.html 이 이미 투수진 전체(선발진+불펜)를 올렸으면(지시 23) 중복해서 붙이지 않는다 */
    var baseBullpen = W.openBullpen;
    W.openBullpen = function () {
      window.__bullpenStaffListed = false;
      var r = typeof baseBullpen === 'function' ? baseBullpen.apply(this, arguments) : undefined;
      if (!ready) return r;
      if (window.__bullpenStaffListed) return r;
      var list = el('bpList');
      if (!list || !benchPlayers.length) return r;
      var head = doc.createElement('div');
      head.className = 'bp-sec';
      head.textContent = '불펜 · 보유 투수';
      list.insertBefore(head, list.firstChild);
      benchPlayers.slice().forEach(function (p) {
        var card = byId(p.cardId);
        var ps = null;
        try { ps = pstatOf(p); } catch (e) { }
        var lockRest = !!(p.cardId && restOf(p.cardId) > 0);
        var lockStart = !!(p.cardId && isStartCard(p.cardId));
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'bp-row' + ((lockRest || lockStart) ? ' rest' : '');
        if (lockRest || lockStart) b.disabled = true;
        b.innerHTML = '<span class="bp-f">' + faceSVG(p) + '</span>' +
          '<span class="bp-n"><b>' + esc(p.n) + (lockRest ? ' · 선발 휴식' : (lockStart ? ' · 선발' : '')) + '</b><i>P · ' + esc(p.trait || '') +
          ' · 구속 ' + (p.cv.velo || '-') + ' · 구위 ' + (p.cv.stuff || '-') + '</i>' +
          '<span class="sta"><u style="width:' + Math.max(6, Math.round(ps ? ps.stam : 100)) + '%"></u></span></span>' +
          '<span class="bp-r">' + (lockRest ? '<b>휴식 ' + restOf(p.cardId) + '경기</b>' : (lockStart ? '<b>선발</b>' : '<b>' + Math.round(ps ? ps.stam : 100) + '%</b>' + (ps ? ps.pitches : 0) + '구')) + '</span>';
        b.addEventListener('click', function () { bringInPitcher(p.cardId); });
        list.insertBefore(b, head.nextSibling);
      });
      return r;
    };
  }

  function bringInPitcher(cardId) {
    if (!G.started || G.over || P.active) return false;
    if (G.off !== 'B') { ctoast('수비 중에만 투수를 바꿀 수 있어요'); return false; }
    var cur = G.pitcher;
    /* 지시 55 (BUILD 2026-12-21.2) — 선발로 등판한 투수는 3경기 휴식 중에는
       투수 교체 탭에서 다시 올릴 수 없다 (마운드에 있는 현재 투수는 제외) */
    if (!cur || cardId !== (cur && cur.cardId)) {
      var rst = restOf(cardId);
      if (rst > 0) {
        var rc = byId(cardId);
        ctoast((rc ? rc.short : '이 투수') + '은 선발 등판 후 휴식 ' + rst + '경기 중이에요');
        try { beep('out'); } catch (e) { }
        return false;
      }
      if (isStartCard(cardId)) {
        var rc2 = byId(cardId);
        ctoast((rc2 ? rc2.short : '이 투수') + '은 선발 투수라 불펜으로 등판할 수 없어요');
        try { beep('out'); } catch (e) { }
        return false;
      }
    }
    var who = null;
    benchPlayers.forEach(function (p) { if (p.cardId === cardId) who = p; });
    if (!cur || !who || cur.cardId === cardId) { closeBullpen(); return false; }
    var oldName = cur.n;
    /* 경기 중 교체는 이 경기 안에서만 유효하다.
       (예전에는 state.lineup.start[0] 까지 고쳐 저장해서, 불펜을 한 번 쓰면
        다음 경기 선발이 그 투수로 영구히 바뀌었다 — 1차 테스트 보고서 3-2) */
    var bl = MY_TEAM.staff.bull.slice();
    var bi = bl.indexOf(who);
    if (bi >= 0) bl[bi] = cur;
    else bl.push(cur);
    /* 나머지 선발진은 유지한다 (전에는 start=[who] 로 밀어 다른 투수가 사라졌다) */
    var restStart = (MY_TEAM.staff.start || []).filter(function (x) { return x !== who; });
    MY_TEAM.staff = { start: [who].concat(restStart), bull: bl };
    MY_TEAM.pitcher = who;
    who.pos = 'P';
    cur.pos = 'P';
    updateCounters();
    benchPlayers = MY_TEAM.staff.bull.slice();
    G.pspec[other(G.off)] = [];
    G.armSpec = null;
    buildFielders();
    try { pstatOf(who).entered = true; } catch (e) { }
    try { PSWAPS[G.off] = (PSWAPS[G.off] || 0) + 1; } catch (e) { }
    try {
      banner('투수 교체', oldName + ' → ' + who.n + ' · ' + (who.trait || ''));
      beep('mitt');
    } catch (e) { }
    updateHud();
    closeBullpen();
    return true;
  }

  /* 자동 플레이(QA봇)용 — 지친 선발(15% 미만)을 불펜의 힘 있는 투수로 바꾼다.
     index.html 의 autoPitcherSwap() 이 0.45~1.3초 투구 사이에 호출한다. */
  function autoBullpenFor() {
    if (!ready || !G.started || G.over || G.paused || P.active || G.off !== 'B') return false;
    var cur = G.pitcher;
    if (!cur || !benchPlayers.length) return false;
    var ps = null;
    try { ps = pstatOf(cur); } catch (e) { return false; }
    if (!ps || ps.stam >= 15) return false;
    var best = null, bestStam = 0;
    benchPlayers.forEach(function (p) {
      if (!p || p === cur) return;
      if (p.cardId && restOf(p.cardId) > 0) return;      /* 휴식 중인 선발은 올리지 않는다 (지시 55) */
      if (p.cardId && isStartCard(p.cardId)) return;     /* 선발진은 불펜 등판 불가 (2라운드 · 12-25) */
      var q = null;
      try { q = pstatOf(p); } catch (e) { }
      var st = q ? q.stam : 100;
      if (st >= 50 && st > bestStam) { best = p; bestStam = st; }
    });
    if (!best) return false;
    return bringInPitcher(best.cardId);
  }


  /* ============================================================
     6-b. 랭킹 마스터 — 9이닝 자동 대결 (AI vs AI)
     카드 스탯만으로 타석 결과를 뽑아 이닝별 점수표를 만든다.
     ============================================================ */
  function simClamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function deckOf(roster, opts) {
    if (!roster) return null;
    var ignoreOwn = !!(opts && opts.ignoreOwn);      /* 다른 사람의 덱은 내 보관함과 무관하게 읽는다 */
    var ids = roster.own || [];
    function pick(id) { var c = byId(id); if (!c) return null; return (ignoreOwn || owned(c.id) > 0) ? effCard(c) : null; }
    var order = (roster.order || []).map(function (x) {
      var id = String(x).split(':')[0];
      return pick(id);
    }).filter(Boolean);
    if (order.length !== 9) {
      var extra = ids.map(byId).filter(function (c) { return c && c.kind === 'bat'; });
      order = order.concat(extra.filter(function (c) { return order.indexOf(c) < 0; }));
      order = order.slice(0, 9);
    }
    if (order.length !== 9) return null;
    var starter = pick((roster.start || [])[0]);
    if (!starter) starter = ids.map(byId).filter(function (c) { return c && c.kind === 'pit'; })[0] || null;
    if (!starter) return null;
    return {
      order: order, starter: starter,
      bull: (roster.bull || []).map(pick).filter(Boolean)
    };
  }

  function myDeck() {
    var lu = state.lineup || defaultLineup();
    /* 랭킹 마스터도 선발 로테이션을 따른다 — 휴식 중인 선발은 건넌다 */
    var rot = rotationOrder(lu.start);
    return deckOf({ own: Object.keys(state.owned), order: lu.order.map(function (s) { return s.id + ':' + s.pos; }), start: rot.ids, bull: lu.bull });
  }

  function simPA(b, p) {
    var off = b.pow * 0.45 + b.acc * 0.40 + b.spd * 0.15;
    var def = p.stuff * 0.45 + p.velo * 0.35 + p.brk * 0.20;
    var d = off - def;
    var pHR = simClamp(0.072 + d * 0.0016, 0.012, 0.20);
    var p3B = simClamp(0.008 + d * 0.0003, 0.001, 0.03);
    var p2B = simClamp(0.048 + d * 0.0010, 0.012, 0.14);
    var p1B = simClamp(0.145 + d * 0.0015, 0.055, 0.31);
    var pBB = simClamp(0.058 - d * 0.0004, 0.020, 0.12);
    var r = Math.random();
    if (r < pHR) return 'HR';
    r -= pHR;
    if (r < p3B) return '3B';
    r -= p3B;
    if (r < p2B) return '2B';
    r -= p2B;
    if (r < p1B) return '1B';
    r -= p1B;
    if (r < pBB) return 'BB';
    return Math.random() < 0.30 ? 'K' : 'OUT';
  }

  function simHalf(team, pit, cursor) {
    var bases = [false, false, false];      // 1루 · 2루 · 3루
    var outs = 0, runs = 0, hits = 0, hr = 0, k = 0, pa = 0;
    var plays = [];
    while (outs < 3 && pa < 24) {
      var b = team.order[cursor % 9];
      cursor++; pa++;
      var ev = simPA(b, pit);
      var rs = 0;
      if (ev === 'HR') {
        rs = 1 + (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0);
        bases = [false, false, false]; hits++; hr++;
        plays.push({ t: 'HR', n: b.short, r: rs });
      } else if (ev === '3B') {
        rs = (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0);
        bases = [false, false, true]; hits++;
        plays.push({ t: '3B', n: b.short, r: rs });
      } else if (ev === '2B') {
        rs = (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0);
        bases = [false, true, bases[0]];
        hits++;
        plays.push({ t: '2B', n: b.short, r: rs });
      } else if (ev === '1B') {
        /* 3루 주자 득점 · 2루 주자는 절반은 홈으로 · 1루 주자는 2루 · 타자는 1루 */
        var from2 = bases[1] ? (Math.random() < 0.55) : false;
        rs = (bases[2] ? 1 : 0) + (from2 ? 1 : 0);
        bases = [true, bases[0], bases[1] && !from2];
        hits++;
        plays.push({ t: '1B', n: b.short, r: rs });
      } else if (ev === 'BB') {
        if (bases[0] && bases[1] && bases[2]) rs = 1;
        else if (bases[0] && bases[1]) bases[2] = true;
        else if (bases[0]) bases[1] = true;
        bases[0] = true;
      } else {
        if (ev === 'K') k++;
        outs++;
      }
      runs += rs;
    }
    return { runs: runs, hits: hits, hr: hr, k: k, plays: plays, cursor: cursor };
  }

  /* 상대 덱(roster 요약)과 9이닝 자동 대결 */
  function simulateVs(opRoster) {
    var mine = myDeck();
    var theirs = deckOf(opRoster, { ignoreOwn: true });
    if (!mine) return { ok: false, why: '내 라인업을 먼저 정해 주세요' };
    if (!theirs) return { ok: false, why: '상대 선수단 정보가 없어요' };
    var A = { deck: mine, cursor: 0, runs: 0, hits: 0, hr: 0, k: 0, lines: [] };
    var B = { deck: theirs, cursor: 0, runs: 0, hits: 0, hr: 0, k: 0, lines: [] };
    var pitA = mine.starter, pitB = theirs.starter;
    var innings = 9;
    for (var inn = 1; inn <= 9; inn++) {
      /* 5회부터는 지친 선발 대신 불펜이 올라온다 */
      if (inn === 6 && B.deck.bull.length) pitB = B.deck.bull[0];
      if (inn === 6 && A.deck.bull.length) pitA = A.deck.bull[0];
      var top = simHalf(A.deck, pitB, A.cursor);   // A 공격 = B 투수
      A.cursor = top.cursor; A.runs += top.runs; A.hits += top.hits; A.hr += top.hr; A.k += top.k;
      A.lines.push({ inn: inn, half: 'top', runs: top.runs, hits: top.hits, hr: top.hr, plays: top.plays });
      var bot = simHalf(B.deck, pitA, B.cursor);
      B.cursor = bot.cursor; B.runs += bot.runs; B.hits += bot.hits; B.hr += bot.hr; B.k += bot.k;
      B.lines.push({ inn: inn, half: 'bot', runs: bot.runs, hits: bot.hits, hr: bot.hr, plays: bot.plays });
    }
    var win = A.runs > B.runs, tie = A.runs === B.runs;
    return {
      ok: true, innings: innings,
      me: { runs: A.runs, hits: A.hits, hr: A.hr, k: A.k, lines: A.lines, pitcher: mine.starter, bull: mine.bull },
      op: { runs: B.runs, hits: B.hits, hr: B.hr, k: B.k, lines: B.lines, pitcher: theirs.starter, bull: theirs.bull },
      win: win, tie: tie
    };
  }

  /* ============================================================
     7. 계정(클라우드) 연결용 API
     ============================================================ */
  /* player_saves.lineup jsonb 한 칸에 라인업과 보유 카드를 함께 싣는다.
     (stats 는 랭킹 뷰에 공개되므로 카드 정보는 공개되지 않는 lineup 쪽에 둔다) */
  function lineupPayload() {
    var lu = state.lineup || defaultLineup();
    return {
      order: lu.order.map(function (s) { return { id: s.id, pos: s.pos }; }),
      bench: lu.bench.slice(), start: lu.start.slice(), bull: lu.bull.slice()
    };
  }
  function cloudLineup() {
    return {
      cardLineup: lineupPayload(),
      cards: {
        ownedCards: state.owned, packs: state.packs, packsBy: state.packsBy,
        lastCheckin: state.lastCheckin || '',
        points: pointsOf(), retrain: retrainOf(), rtPaid: state.rtPaid, train: state.train || {},
        stars: starsOf(), zigzagBalls: zigzagOf(), specBalls: sanitizeSpecBalls(state.specBalls), lastLoginRewardAt: Math.max(0, Math.round(+state.lastLoginRewardAt || 0)),
        enh: state.enh || {},
        rest: state.rest || {},
        masterPtsDay: state.masterPtsDay || '', masterPtsToday: Math.max(0, Math.round(+state.masterPtsToday || 0)),
        walletAt: Math.max(0, Math.round(+state.walletAt || 0)),
        cardsAt: Math.max(0, Math.round(+state.cardsAt || 0)),
        v: 9
      }
    };
  }
  /* stats 쪽에만 남은 포인트·훈련값도 복원한다(다른 기기에서 들어온 경우 대비) */
  function applyPoints(sv) {
    if (!sv || typeof sv !== 'object') return false;
    var changed = false;
    /* 지갑(포인트·스타) — 서버 쪽이 더 나중에 바뀐 값이면 그 값을 그대로 따른다.
       동전게임에서 잃은 재화가 새로고침 때 서버의 옛 값으로 되살아나지 않게 (BUILD 2026-12-11.5) */
    var svAt = Math.max(0, Math.round(+sv.walletAt || 0));
    var pv = Math.max(0, Math.round(+sv.points || 0));
    var svS = Math.max(0, Math.round(+sv.stars || 0));
    var nowAt = Math.round(+state.walletAt || 0);
    if (svAt > nowAt) {
      if (pv !== pointsOf()) { state.points = pv; changed = true; }
      if (svS !== starsOf()) { state.stars = svS; changed = true; }
      state.walletAt = svAt;
      walletSnap.p = pointsOf(); walletSnap.s = starsOf();
    } else if (nowAt > svAt) {
      /* 이 기기가 더 나중에 바뀐 지갑 — 그 값을 그대로 둔다(잃은 재화가 옛 값으로 돌아오지 않게) */
    } else {
      if (pv > pointsOf()) { state.points = pv; changed = true; }
      if (svS > starsOf()) { state.stars = svS; changed = true; }
    }
    var rv = Math.max(0, Math.round(+sv.retrain || 0));
    if (rv > retrainOf()) { state.retrain = rv; changed = true; }
    var tv = sanitizeTrain(sv.train);
    Object.keys(tv).forEach(function (k) {
      var cur = state.train && state.train[k];
      if (!cur || (cur.lv | 0) < (tv[k].lv | 0)) {
        if (!state.train) state.train = {};
        state.train[k] = tv[k]; changed = true;
      }
    });
    /* 별도 재화·접속 보상 시각도 stats 쪽에서 되살린다 */
    var svZig = Math.max(0, Math.round(+sv.zigzagBalls || 0));
    if (svZig > zigzagOf()) { state.zigzagBalls = svZig; changed = true; }
    var svSp = sanitizeSpecBalls(sv.specBalls);
    Object.keys(svSp).forEach(function (k) {
      if (specCount(k) < svSp[k]) { if (!state.specBalls || typeof state.specBalls !== 'object') state.specBalls = {}; state.specBalls[k] = svSp[k]; changed = true; }
    });
    var svLr = Math.max(0, Math.round(+sv.lastLoginRewardAt || 0));
    if (svLr > Math.max(0, Math.round(+state.lastLoginRewardAt || 0))) { state.lastLoginRewardAt = svLr; changed = true; }
    if (sv.rtPaid !== undefined && sv.rtPaid !== null) {
      var paid = Math.max(0, Math.round(+sv.rtPaid || 0));
      if (state.rtPaid === null || state.rtPaid === undefined || paid > state.rtPaid) { state.rtPaid = paid; changed = true; }
    }
    if (mergeMasterPts(sv.masterPtsDay, sv.masterPtsToday)) changed = true;
    if (mergeMasterStars(sv.masterStarDay, sv.masterStarToday)) changed = true;
    /* 🪙 동전게임 전적 — 판 수(w+l)가 많은 쪽, 같으면 최근 기록이 더 새 쪽을 남긴다 (2026-12-11.8) */
    if (mergeCoin(sv.coin)) changed = true;
    /* 📢 공고 닫기 보상 수령 플래그 (2026-12-11.10) — 다른 기기에서 받았으면 또 주지 않는다 */
    if (mergeNotice(sv.notice)) changed = true;
    /* 출석 날짜(KST) — 더 최근 문자 쪽을 남긴다 */
    var ck = String(sv.lastCheckin || '').slice(0, 10);
    if (ck && ck > String(state.lastCheckin || '')) { state.lastCheckin = ck; changed = true; }
    if (changed) { saveLocal(); refreshTeam(); updateCounters(); }
    return changed;
  }
  /* 랭킹 마스터 일일 포인트 합치기 — 더 최근 날짜가 정본, 같은 날이면 지급액이 큰 쪽 */
  function mergeMasterPts(day, today) {
    var d = String(day || '').slice(0, 10);
    var v = Math.max(0, Math.round(+today || 0));
    var cur = String(state.masterPtsDay || '');
    var cv = Math.max(0, Math.round(+state.masterPtsToday || 0));
    var now = todayKST();
    if (!d || d > now) return false;
    if (cur !== now) { state.masterPtsDay = now; state.masterPtsToday = (d === now ? v : 0); return true; }
    if (d === cur && v > cv) { state.masterPtsToday = v; return true; }
    return false;
  }
  /* 동전게임 전적 합치기 — 서버(stats.coin)와 기기 중 판 수가 많은 쪽이 정본,
     같으면 최근 기록 시각이 더 새 쪽. 서버 값은 정규화해 받는다(변조·옛 형식 대비) */
  function mergeCoin(rc) {
    if (!rc || typeof rc !== 'object') return false;
    var r = coinBackfill(coinNorm(rc));
    var cur = coinBackfill(coinNorm(state.coin));
    var rt = r.w + r.l, lt = cur.w + cur.l;
    if (rt < lt) return false;
    if (rt === lt) {
      if (!rt) return false;
      if (coinLastAt(r) <= coinLastAt(cur)) return false;
    }
    state.coin = r;
    return true;
  }
  function cloudStats() { return { ownedCards: state.owned, packs: state.packs, packsBy: state.packsBy }; }
  /* 계정 복원 — 서버 기록이 정본이다.
     보유 카드는 합집합으로 합쳐(기기에서 받은 카드가 사라지지 않게), 팩은 큰 쪽을 남긴다. */
  function applyCloud(lu) {
    if (!lu || typeof lu !== 'object') return false;
    var c = lu.cards || lu;                        /* 예전 형태(stats.ownedCards)도 받아 준다 */
    if (!c || !c.ownedCards || typeof c.ownedCards !== 'object') return false;
    var own = sanitizeOwned(c.ownedCards);
    /* 서버가 카드·팩을 더 나중에 바꿨는가? (BUILD 2026-12-11.10)
       관리자가 DB에서 레전드 카드·팩을 지우면 cardsAt 을 더 큰 시각으로 올린다.
       그때는 합집합·Math.max 로 폰 값을 살리지 않고 **서버 상태를 정본으로 그대로 채택**한다.
       서버 cardsAt 이 없으면(옛 저장) 지금까지처럼 합친다. */
    var sCardsAt = Math.max(0, Math.round(+c.cardsAt || 0));
    var adopt = sCardsAt > Math.max(0, Math.round(+state.cardsAt || 0));
    if (!Object.keys(own).length && !adopt) return false;
    quiet = true;
    if (adopt) {
      if (Object.keys(own).length) {
        state.owned = own;
      } else {
        /* 서버가 전부 0 — 기본 13명만 남긴다 */
        var o0 = {};
        BASE_CARDS.forEach(function (x) { o0[x.id] = 1; });
        state.owned = o0;
      }
      var pbA = normPacks(c.packsBy);
      if (!pbA.bronze && !pbA.silver && !pbA.gold && !pbA.diamond && !pbA.platinum && !pbA.legend && +c.packs > 0) pbA.silver = Math.max(0, Math.round(+c.packs || 0));
      state.packsBy = pbA;
      syncPacks();
    } else {
      var merged = {};
      Object.keys(state.owned).forEach(function (k) { merged[k] = state.owned[k]; });
      Object.keys(own).forEach(function (k) { merged[k] = Math.max(merged[k] || 0, own[k]); });
      state.owned = merged;
      var pb = normPacks(c.packsBy);
      /* 예전 형태(팩 합계만 있는 저장)는 브론즈·실버 팩으로 본다 */
      if (!pb.bronze && !pb.silver && !pb.gold && +c.packs > 0) pb.silver = Math.max(0, Math.round(+c.packs || 0));
      PACK_ORDER.forEach(function (t) {
        state.packsBy[t] = Math.max(state.packsBy[t] | 0, pb[t] | 0);
      });
      syncPacks();
    }
    var line = lu.cardLineup ? sanitizeLineup(lu.cardLineup) : null;
    var bad = false;
    if (line) {
      var ids = line.order.map(function (s) { return s.id; })
        .concat(line.bench, line.start, line.bull);
      bad = ids.some(function (id) { return !state.owned[id]; });
    }
    state.lineup = (line && !bad) ? line : autoLineup();
    if (adopt) { state.cardsAt = sCardsAt; cardsSnap = cardsSig(); }
    /* 출석 기록은 서버가 정본 — 더 최근(문자열 비교) 쪽을 남긴다 */
    if (c.lastCheckin && String(c.lastCheckin) > String(state.lastCheckin || '')) state.lastCheckin = String(c.lastCheckin).slice(0, 10);
    /* 포인트·재훈련권·훈련 배분은 서버와 큰 쪽을 남긴다 */
    state.retrain = Math.max(retrainOf(), Math.max(0, Math.round(+c.retrain || 0)));
    /* 지갑(포인트·스타) — 서버가 더 나중에 바뀐 값이면 그 값을 그대로 따른다.
       동전게임·상점처럼 줄어든 재화가 새로고침으로 되살아나지 않게 (BUILD 2026-12-11.5) */
    var cAt = Math.max(0, Math.round(+c.walletAt || 0));
    var cP = Math.max(0, Math.round(+c.points || 0));
    var cS = Math.max(0, Math.round(+c.stars || 0));
    var myAt = Math.round(+state.walletAt || 0);
    if (cAt > myAt) {
      state.points = cP; state.stars = cS; state.walletAt = cAt;
      walletSnap.p = pointsOf(); walletSnap.s = starsOf();
    } else if (myAt > cAt) {
      /* 이 기기가 더 나중에 바뀐 지갑 — 서버의 옛 큰 값으로 되살리지 않는다 */
    } else {
      /* 시각 기록이 없는 옛 저장 — 기기와 서버 중 많은 쪽을 남긴다 */
      state.points = Math.max(pointsOf(), cP);
      state.stars = Math.max(starsOf(), cS);
    }
    state.zigzagBalls = Math.max(zigzagOf(), Math.max(0, Math.round(+c.zigzagBalls || 0)));
    var csp = sanitizeSpecBalls(c.specBalls);
    Object.keys(csp).forEach(function (k) {
      if (specCount(k) < csp[k]) { if (!state.specBalls || typeof state.specBalls !== 'object') state.specBalls = {}; state.specBalls[k] = csp[k]; }
    });
    /* 접속 보상 시각 — 더 최근에 받은 쪽이 정본 (두 기기에서 두 번 받지 않게) */
    var lrAt = Math.max(0, Math.round(+c.lastLoginRewardAt || 0));
    if (lrAt > Math.max(0, Math.round(+state.lastLoginRewardAt || 0))) state.lastLoginRewardAt = lrAt;
    var paid = (c.rtPaid === undefined || c.rtPaid === null) ? null : Math.max(0, Math.round(+c.rtPaid || 0));
    if (paid !== null) state.rtPaid = Math.max(state.rtPaid === null || state.rtPaid === undefined ? 0 : state.rtPaid, paid);
    mergeMasterPts(c.masterPtsDay, c.masterPtsToday);
    var ct = sanitizeTrain(c.train);
    Object.keys(ct).forEach(function (k) {
      var cur = state.train && state.train[k];
      if (!cur || (cur.lv | 0) < (ct[k].lv | 0)) {
        if (!state.train) state.train = {};
        state.train[k] = ct[k];
      }
    });
    /* 강화 단계 — 서버와 큰 쪽을 남긴다 (기기에서 올린 강화가 되돌려지지 않게) */
    var ce = sanitizeEnh(c.enh);
    Object.keys(ce).forEach(function (k) {
      var cur = state.enh && state.enh[k];
      if (!cur || (cur.lv | 0) < (ce[k].lv | 0)) {
        if (!state.enh) state.enh = {};
        state.enh[k] = ce[k];
      }
    });
    /* 선발 로테이션 — 남은 휴식이 큰 쪽을 남긴다(덜 쓰인 쪽으로 풀리지 않게) */
    var cr = sanitizeRest(c.rest);
    Object.keys(cr).forEach(function (k) {
      if (restOf(k) < cr[k]) { if (!state.rest) state.rest = {}; state.rest[k] = cr[k]; }
    });
    saveLocal();
    refreshTeam();
    if (el('collSheet') && el('collSheet').classList.contains('show')) renderColl();
    updateCounters();
    quiet = false;
    return true;
  }

  /* ============================================================
     8. 이벤트 · 시작
     ============================================================ */
  function bind() {
    var collBtn = el('collBtn');
    if (collBtn) collBtn.addEventListener('click', openColl);
    var packBtn = el('packBtn');
    if (packBtn) packBtn.addEventListener('click', openPacks);
    var collX = el('collX'); if (collX) collX.addEventListener('click', closeColl);
    var cardX = el('cardX'); if (cardX) cardX.addEventListener('click', closeCard);
    var packX = el('packX'); if (packX) packX.addEventListener('click', function () { el('packSheet').classList.remove('show'); });
    var pickX = el('pickX'); if (pickX) pickX.addEventListener('click', closePick);
    var pOpen = el('packOpen'); if (pOpen) pOpen.addEventListener('click', openPackAnim);
    var pToColl = el('packToColl');
    if (pToColl) pToColl.addEventListener('click', function () { el('packSheet').classList.remove('show'); openColl(); });

    var grid = el('collGrid');
    if (grid) grid.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-id]') : null;
      if (b) openCard(b.getAttribute('data-id'));
    });
    var filters = el('collFilters');
    if (filters) filters.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('button[data-v]') : null;
      if (!b) return;
      var grp = b.parentNode.getAttribute('data-grp');
      FILT[grp] = b.getAttribute('data-v');
      Array.prototype.forEach.call(b.parentNode.querySelectorAll('button'), function (x) {
        x.classList.toggle('on', x === b);
      });
      renderColl();
      try { beep('catch'); } catch (e) { }
    });

    var luDone = el('luDone');
    if (luDone) {
      var clone = luDone.cloneNode(true);
      luDone.parentNode.replaceChild(clone, luDone);
      clone.addEventListener('click', applyLineup2);
    }
    var luReset = el('luReset');
    if (luReset) {
      var c2 = luReset.cloneNode(true);
      luReset.parentNode.replaceChild(c2, luReset);
      c2.addEventListener('click', resetLineup2);
    }
    doc.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (el('pickSheet') && el('pickSheet').classList.contains('show')) { closePick(); return; }
      if (el('cardSheet') && el('cardSheet').classList.contains('show')) { closeCard(); return; }
      if (el('collSheet') && el('collSheet').classList.contains('show')) { closeColl(); return; }
      if (el('packSheet') && el('packSheet').classList.contains('show')) { el('packSheet').classList.remove('show'); return; }
      closePosMenu();
    });
  }

  function start() {
    loadLocal();
    applyTeam();
    try { applyOpponent(typeof G !== 'undefined' ? G.diff : 1); } catch (e) { }
    ready = true;
    bind();
    hookGame();
    refreshTeam();
    updateCounters();
    var pc = el('packOwn'); if (pc) pc.textContent = '보유 팩 ' + state.packs;
    if (state.welcome) {
      state.welcome = 0;
      saveLocal();
      if (state.signedIn && state.packs > 0) ctoast('웰컴 랜덤팩 ' + state.packs + '개 · 카드 뽑기에서 열어 보세요');
    }
  }

  W.CardGame = {
    cards: CARDS,
    total: TOTAL,
    poolTotal: POOL_TOTAL,
    state: state,
    gradeName: gradeName,
    gradeInfo: function (g) { return GRADE[g] || null; },
    grades: GRADE_ORDER.slice(),
    pools: function () {
      var o = {};
      GRADE_ORDER.forEach(function (g) { o[g] = (POOL[g] || []).length; });
      return o;
    },
    playerOf: playerOf,
    owned: owned,
    ownedCount: ownedCount,
    assign: assignCard,
    draw: drawOne,
    applyCloud: applyCloud,
    cloudStats: cloudStats,
    cloudLineup: cloudLineup,
    cloudState: function () { return { ownedCards: state.owned, packs: state.packs, packsBy: state.packsBy, points: pointsOf(), retrain: retrainOf(), rtPaid: state.rtPaid, train: state.train, enh: state.enh, rest: state.rest, stars: starsOf(), walletAt: Math.max(0, Math.round(+state.walletAt || 0)), zigzagBalls: zigzagOf(), specBalls: sanitizeSpecBalls(state.specBalls), lastCheckin: state.lastCheckin || '', lastLoginRewardAt: Math.max(0, Math.round(+state.lastLoginRewardAt || 0)), masterPtsDay: state.masterPtsDay || '', masterPtsToday: Math.max(0, Math.round(+state.masterPtsToday || 0)), masterStarDay: state.masterStarDay || '', masterStarToday: Math.max(0, Math.round(+state.masterStarToday || 0)) }; },
    points: pointsOf,
    retrain: retrainOf,
    stars: starsOf,
    walletAt: function () { return Math.max(0, Math.round(+state.walletAt || 0)); },
    cardsAt: function () { return Math.max(0, Math.round(+state.cardsAt || 0)); },
    coinFlip: coinFlip,
    coinStat: coinStat,
    coinState: coinState,
    addStars: addStars,
    zigzag: zigzagOf,
    addZigzag: addZigzag,
    useZigzag: useZigzag,
    /* 특수 공 9종 (지시 54 · BUILD 2026-12-21.2) — 상점·인게임 특수구 상점·장전·소모 */
    specCount: specCount,
    specTotal: specTotal,
    addSpec: addSpec,
    useSpec: useSpec,
    specList: specList,
    buySpec: buySpec,
    specKeys: SPEC_KEYS.slice(),
    shop: shopState,
    shopOrder: SHOP_ORDER,
    buyShop: buyShop,
    loginRewardLeft: loginRewardLeft,
    loginRewardAt: function () { return Math.max(0, Math.round(+state.lastLoginRewardAt || 0)); },
    setLoginRewardAt: function (ms) { state.lastLoginRewardAt = Math.max(0, Math.round(+ms || 0)); saveLocal(); updateCounters(); return state.lastLoginRewardAt; },
    claimLoginReward: claimLoginReward,
    addPoints: addPoints,
    addRetrain: addRetrain,
    awardMatch: awardMatch,
    masterPoints: masterPoints,
    masterStars: masterStars,
    awardMasterStars: awardMasterStars,
    train: train,
    retrainCard: retrain,
    trainInfo: function (id) { return { lv: trainLv(id), add: trainAdd(id), next: trainNextCost(id), max: trainMaxOf(id) }; },
    trainLv: trainLv,
    hasTraining: function (id) { return trainLv(id) > 0; },
    /* 카드 강화 (+0~+5강 · 1회 100P · 실패 시 카드 삭제) */
    enhance: enhance,
    enhLv: enhLv,
    enhAdd: enhAdd,
    enhPct: enhPct,
    enhCost: ENH_COST,
    enhMax: ENH_MAX,
    enhOk: function (id) { var c = byId(id); return !!c && enhOkCard(c) && owned(id) > 0; },
    enhInfo: function (id) {
      var c = byId(id);
      return {
        lv: enhLv(id), add: enhAdd(id), pct: enhPct(id), cost: ENH_COST, max: ENH_MAX,
        ok: !!c && enhOkCard(c) && owned(id) > 0, base: !!(c && c.base), pool: c ? enhPoolOf(c) : []
      };
    },
    loseCard: loseCard,
    statName: statNm,
    /* 선발 로테이션 — 카드 ID로 남은 휴식 경기 수 / 경기 종료 정산 */
    restOf: restOf,
    rotationPick: function () { return rotationPick(); },
    finishGame: finishGame,
    restAll: function () { return Object.assign({}, state.rest); },
    ovr: ovrOf,
    ovrById: ovrById,
    packs: PACKS,
    packOrder: PACK_ORDER,
    packsBy: function () { return Object.assign({}, state.packsBy); },
    addPack: giftPacks,
    /* 📢 오늘의 공고 닫기 보상 (2026-12-11.10) */
    noticeClaim: noticeClaim,
    noticeClaimed: noticeClaimed,
    noticeState: noticeState,
    buehrlePending: buehrlePending,
    checkDaily: checkDaily,
    lastCheckin: function () { return state.lastCheckin || ''; },
    todayKST: todayKST,
    packInfo: function (t) { return PACKS[t] || null; },
    difficultyPack: difficultyPack,
    opponentOf: opponentOf,
    opponentPreview: opponentPreview,
    applyOpponent: applyOpponent,
    applyTeam: applyTeam,
    refresh: refreshTeam,
    openCollection: openColl,
    openPacks: openPacks,
    openChoice: openChoice,
    grantChoice: grantChoice,
    openLineup: openLineup2,
    bench: function () { return benchPlayers.map(function (p) { return p.cardId; }); },
    team: function () {
      return MY_TEAM.players.map(function (p) {
        return { n: p.n, cardId: p.cardId, pos: p.pos, grade: p.grade, bat: p.bat, pow: p.pow, spd: p.spd, fld: p.fld, vel: p.vel, ctl: p.ctl, brk: p.brk, hand: p.hand, arm: p.arm };
      });
    },
    lineup: function () { return cloudLineup().cardLineup; },
    rosterSummary: function () {
      var lu = state.lineup || defaultLineup();
      var oq = {};
      Object.keys(state.owned).forEach(function (k) { if (state.owned[k] > 0) oq[k] = state.owned[k]; });
      /* 훈련·강화도 함께 싣는다 — 다른 사람이 이 덱으로 CPU 대전을 걸면 그 수치 그대로 재현된다.
         보유하지 않은 카드의 기록은 뺀다(보관함 정리 뒤 남은 값 방지). */
      function pickRec(src) {
        var o = {};
        if (src && typeof src === 'object') Object.keys(src).forEach(function (k) {
          var r = src[k];
          if (!r || typeof r !== 'object' || !state.owned[k]) return;
          var lv = Math.round(+r.lv || 0);
          if (lv <= 0) return;
          var add = {};
          if (r.add) Object.keys(r.add).forEach(function (s) { var v = Math.round(+r.add[s] || 0); if (v > 0) add[s] = v; });
          o[k] = { lv: lv, add: add };
        });
        return o;
      }
      return {
        own: Object.keys(state.owned),
        ownq: oq,
        packsBy: Object.assign({}, state.packsBy),
        order: lu.order.map(function (s) { return s.id + ':' + s.pos; }),
        bench: lu.bench.slice(),
        start: lu.start.slice(),
        bull: lu.bull.slice(),
        train: pickRec(state.train),
        enh: pickRec(state.enh),
        /* 선발 로테이션 휴식 — 관리자 상세·상대 확인용 (rest[카드ID] = 남은 휴식 경기 수) */
        rest: (function () {
          var o = {};
          if (state.rest && typeof state.rest === 'object') Object.keys(state.rest).forEach(function (k) {
            var v = Math.round(+state.rest[k] || 0);
            if (v > 0) o[k] = v;
          });
          return o;
        })()
      };
    },
    grantWelcome: function () {
      if (state.packs > 0) return 0;
      addPack('silver', 2);
      saveLocal(); emit(); updateCounters();
      return 2;
    },
    setAdmin: function (on) { state.admin = !!on; },
    /* 관리자 지금인가 — 화면(강화 칸)에서도 쓴다 */
    isAdminNow: isAdminNow,
    /* 관리자: 전체 카드 중 없는 것만 채우기 (지시 36·37) — 채운 장수를 돌려 준다 */
    adminAllCards: adminAllCards,
    allCardCount: function () { return Object.keys(BY_ID).length; },
    /* 관리자: 모든 카드 보유 상태로 만들고 팩을 채운다 */
    ownEverything: function (packs) {
      var ids = Object.keys(BY_ID);
      ids.forEach(function (id) { state.owned[id] = Math.max(1, state.owned[id] || 0); });
      if (packs !== undefined) state.packs = Math.max(state.packs, packs | 0);
      state.lineup = autoLineup();
      saveLocal(); emit(); refreshTeam(); updateCounters();
      return ids.length;
    },
    setSignedIn: function (on, isAdmin) {
      state.signedIn = !!on;
      state.admin = !!isAdmin;
      updateCounters();
      if (el('packSheet') && el('packSheet').classList.contains('show')) openPacks();
    },
    signedIn: function () { return !!state.signedIn; },
    cloudLineup: cloudLineup,
    applyPoints: applyPoints,
    simulateVs: simulateVs,
    deckOf: deckOf,
    rosterLineup: rosterLineup,
    cardWithBonus: cardWithBonus,
    cardName: function (id) { var c = byId(id); return c ? c.short : ''; },
    resetGuest: function () {
      wipeLocalState();
    },
    /* 계정 전환·로그아웃 — 이 브라우저의 보관함을 완전히 비운다 (서버 값은 그대로) */
    wipeAll: function () { wipeLocalState(); },
    setOnChange: function (fn) { onChange = fn; },
    save: function () { saveLocal(); emit(); updateCounters(); }
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  /* 게임 본편(index.html)이 자동 플레이에서 불펜을 쓸 수 있게 열어 둔다 */
  W.autoBullpenFor = autoBullpenFor;
})();
