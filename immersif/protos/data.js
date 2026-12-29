// Données réelles relevées sur l'accueil de mlsMOVIES (rangée « À la une » et carrousel), 29/12/2026.
export const APP = "http://localhost:8084";
const T = (size, file) => `https://image.tmdb.org/t/p/${size}/${file}`;
const fiche = (path) => `${APP}${path}`;

/** Les 20 films de la rangée « À la une », dans l'ordre de l'accueil. */
export const FILMS = [
  ["L'Agent secret", 2025, "w342", "4oi7za0reasYzAGPFK0kR6feZH3.jpg", "/title/bodlav%3A164167528?title=L%27Agent+secret"],
  ["Les Nouvelles Mésaventures de Cliff Booth", 2026, "w342", "bnDQDRV4kRzg3NOkzOUg6qVKS6N.jpg", "/title/mewdew%3Am-1457866?title=Les+Nouvelles+M%C3%A9saventures+de+Cliff+Booth"],
  ["Hunger Games : Lever de soleil sur la moisson", 2026, "w342", "3jDPLGpt7rHqiObTWCejedi9bgw.jpg", "/title/mewdew%3Am-1300968?title=Hunger+Games+%3A+Lever+de+soleil+sur+la+moisson"],
  ["Scrooge", 2026, "w342", "1P0pCmXLJPb0CeLWEJYqiWVNJDZ.jpg", "/title/mewdew%3Am-1567605?title=Scrooge"],
  ["Ghost Soldier", 2026, "w342", "cKN3Dhlp6GY2VppTUJ5mUX6vSsS.jpg", "/title/mewdew%3Am-1562642?title=Ghost+Soldier"],
  ["Ray Gunn", 2026, "w342", "6nk2JzxSHj8AsecBcL9wfQHObsX.jpg", "/title/mewdew%3Am-940009?title=Ray+Gunn"],
  ["Club Kid", 2026, "w500", "lfznSwfaXWLxW5TR09IoNV9OwhM.jpg", "/title/lilystream%3Amovie~11585239?title=Club+Kid"],
  ["Mon beau-père, ma belle-fille et moi", 2026, "w500", "tAJeM7WTjgkvGeCH8zjIA7kFlHW.jpg", "/title/lilystream%3Amovie~11400336?title=Mon+beau-p%C3%A8re%2C+ma+belle-fille+et+moi"],
  ["Le Chat Chapeauté", 2026, "w342", "jBcFgdERUGw0au9fYZc5X9M8Dfs.jpg", "/title/fluxora%3Amovie~11117898?title=Le+Chat+Chapeaut%C3%A9"],
  ["Spider-Man : Brand New Day", 2026, "w342", "y5XPLsWIYDihUi7AB99Pvwrc3nw.jpg", "/title/mewdew%3Am-969681?title=Spider-Man+%3A+Brand+New+Day"],
  ["L'Odyssée", 2026, "w342", "e0WY2Y5ED4KvAY1QXdroyMDHVwu.jpg", "/title/mewdew%3Am-1368337?title=L%27Odyss%C3%A9e"],
  ["Wildwood : La prophétie de la forêt", 2026, "w500", "ygksy1vwcudJLscSD0tk6cLJiIQ.jpg", "/title/lilystream%3Amovie~1791523?title=Wildwood+%3A+La+proph%C3%A9tie+de+la+for%C3%AAt"],
  ["Victorian Psycho", 2026, "w342", "hNa93P4GP6nxi5LybmIRvo1HMzZ.jpg", "/title/streamflix%3Amovie~11379486?title=Victorian+Psycho"],
  ["Just Play Dead", 2026, "w342", "e0WaDBrrBAMcq2stAXCR7rXEsiw.jpg", "/title/bodlav%3A170631188?title=Just+Play+Dead"],
  ["Digger", 2026, "w500", "gPCCGMQCrrMNM3mR3vqIdbdJxJ5.jpg", "/title/lilystream%3Amovie~11248832?title=Digger"],
  ["Closer 3 : L'un sans l'autre", 2026, "w342", "ysbSOBID2RpbisCQcU6wPp5iUI7.jpg", "/title/bodlav%3A170602880?title=Closer+3+%3A+L%27un+sans+l%27autre"],
  ["Felicidades", 2026, "w342", "rbZHQQ0FBpBZjSLeyWpHnGaZGgb.jpg", "/title/bodlav%3A170527392?title=Felicidades"],
  ["A Prayer for the Dying", 2026, "w342", "kSxGXegvxbi1HArfrjx6956J3H5.jpg", "/title/bodlav%3A170546264?title=A+Prayer+for+the+Dying"],
  ["De haut vol 2", 2026, "w342", "6XyqqjgKVB0qLNnQSPqYtTKpkp4.jpg", "/title/bodlav%3A170536828?title=De+haut+vol+2"],
  ["Cat Cam", 2026, "w342", "xq35gT1mjqbaM9admu1AHDa7nvg.jpg", "/title/bodlav%3A170517956?title=Cat+Cam"],
].map(([title, year, size, file, path]) => ({ title, year, poster: T(size, file), href: fiche(path) }));

/** Les films du carrousel « À la une », avec leur image, leur logo et leur bande-annonce. */
export const SLIDES = [
  {
    title: "Hunger Games : Lever de soleil sur la moisson",
    backdrop: T("w1280", "aqFZcr2dxSZ2UwWSo1WC6C0rwDf.jpg"),
    logo: T("w780", "aduKzQzakw8vuibwtiEzHAmxL2u.png"),
    meta: ["★ 7.6", "2026", "2h 39", "PG-13", "Science-Fiction · Action · Aventure"],
    tagline: "Bienvenue à la deuxième édition de l'expiation.",
    overview:
      "Vingt-quatre ans avant les Jeux qui verront triompher Katniss Everdeen, Haymitch Abernathy, 16 ans, est tiré au sort pour participer aux 50ème Hunger Games, les plus cruels jamais organisés.",
    trailer: { key: "FlcPlmv63x0", lang: "VF" },
    href: fiche("/title/mewdew%3Am-1300968?title=Hunger+Games+%3A+Lever+de+soleil+sur+la+moisson"),
  },
  {
    title: "Les Nouvelles Mésaventures de Cliff Booth",
    backdrop: T("w1280", "mvq0BxiAkkoYo1lLJ5rS6rssqll.jpg"),
    logo: T("w780", "9oRaR0ilYpTuAa8oqu7nxrGhS4C.png"),
    meta: ["★ 7.3", "2026", "2h 23", "R", "Comédie · Crime"],
    tagline: "Sans le sou, impitoyable... mais intègre.",
    overview:
      "En tant que « fixer », Booth serait l'homme que les studios appelleraient quand quelque chose doit disparaître discrètement.",
    trailer: { key: "1GRrNvSUtB8", lang: "VF" },
    href: fiche("/title/mewdew%3Am-1457866?title=Les+Nouvelles+M%C3%A9saventures+de+Cliff+Booth"),
  },
  {
    title: "Scrooge",
    backdrop: T("w1280", "274ahmbkJSzdmcWrWSTu9DFv5rp.jpg"),
    logo: T("w780", "lyW3kOvNkIPK7T1SvqmYWIVjZbe.png"),
    meta: ["★ 7.5", "2026", "1h 56", "PG-13", "Fantastique · Comédie"],
    tagline: "Pour changer son futur, il va revivre son passé.",
    overview: "",
    trailer: { key: "9I1Y5tpr00U", lang: "VF" },
    href: fiche("/title/mewdew%3Am-1567605?title=Scrooge"),
  },
  {
    title: "Ghost Soldier",
    backdrop: T("w1280", "3yBbNsYEvhpC5IFTOie4muljvsI.jpg"),
    logo: T("w780", "4JfpiLomgK3cUFjjaccvNYpU4Lo.png"),
    meta: ["★ 7.6", "2026", "1h 30", "PG-13", "Action · Thriller"],
    tagline: "Heaven sent. Hell to pay.",
    overview: "Fitzgerald, un homme solitaire au passé mystérieux qui mène une vie tranquille dans sa ville natale.",
    trailer: { key: "UKaWzMf9Ybc", lang: "VO" },
    href: fiche("/title/mewdew%3Am-1562642?title=Ghost+Soldier"),
  },
  {
    title: "Mon beau-père, ma belle-fille et moi",
    backdrop: T("w1280", "nubnNXuMArUhiDW1nUevGsG65x9.jpg"),
    logo: T("w780", "dHS5maiA3h9B1Ept6i7tFx5rqJk.png"),
    meta: ["2026", "1h 46", "PG-13", "Comédie · Romance"],
    tagline: "Every family has its traditions.",
    overview:
      "L’anxiété de Greg Furniker explose lorsqu’il apprend que son fils compte épouser sa nouvelle petite amie, Olivia.",
    trailer: { key: "aVRwOtD6Jh0", lang: "VF" },
    href: fiche("/title/lilystream%3Amovie~11400336?title=Mon+beau-p%C3%A8re%2C+ma+belle-fille+et+moi"),
  },
  {
    title: "Spider-Man : Brand New Day",
    backdrop: T("w1280", "subj7knTn4DeS6KS7qI66EQKe9i.jpg"),
    logo: T("w780", "tgP7ObEpWnEUkWA8qTpj26Vaik7.png"),
    meta: ["2026", "2h 30", "PG-13", "Science-Fiction · Action · Aventure"],
    tagline: "Le monde a peut-être oublié Peter Parker, mais lui, il ne les a pas oubliés.",
    overview: "",
    trailer: { key: "jzwvBzTC_6c", lang: "VF" },
    href: fiche("/title/mewdew%3Am-969681?title=Spider-Man+%3A+Brand+New+Day"),
  },
];

/** Accueil normal après la pellicule : les rangées de l'accueil actuel (relevées le 29/12/2026). */
export const ROWS = [
  {
    title: "Films",
    href: `${APP}/search?q=`,
    items: [["L'Agent secret", 2025, "https://image.tmdb.org/t/p/w342/4oi7za0reasYzAGPFK0kR6feZH3.jpg", "/title/kalkov%3A3583988?title=L%27Agent+secret"], ["Les Nouvelles Mésaventures de Cliff Booth", 2026, "https://image.tmdb.org/t/p/w342/bnDQDRV4kRzg3NOkzOUg6qVKS6N.jpg", "/title/mewdew%3Am-1457866?title=Les+Nouvelles+M%C3%A9saventures+de+Cliff+Booth"], ["Hunger Games : Lever de soleil sur la moisson", 2026, "https://image.tmdb.org/t/p/w342/3jDPLGpt7rHqiObTWCejedi9bgw.jpg", "/title/mewdew%3Am-1300968?title=Hunger+Games+%3A+Lever+de+soleil+sur+la+moisson"], ["Scrooge", 2026, "https://image.tmdb.org/t/p/w342/1P0pCmXLJPb0CeLWEJYqiWVNJDZ.jpg", "/title/mewdew%3Am-1567605?title=Scrooge"], ["Ghost Soldier", 2026, "https://image.tmdb.org/t/p/w342/cKN3Dhlp6GY2VppTUJ5mUX6vSsS.jpg", "/title/mewdew%3Am-1562642?title=Ghost+Soldier"], ["Ray Gunn", 2026, "https://image.tmdb.org/t/p/w342/6nk2JzxSHj8AsecBcL9wfQHObsX.jpg", "/title/mewdew%3Am-940009?title=Ray+Gunn"], ["Club Kid", 2026, "https://image.tmdb.org/t/p/w500/lfznSwfaXWLxW5TR09IoNV9OwhM.jpg", "/title/lilystream%3Amovie~11585239?title=Club+Kid"], ["Le Chat Chapeauté", 2026, "https://image.tmdb.org/t/p/w342/jBcFgdERUGw0au9fYZc5X9M8Dfs.jpg", "/title/fluxora%3Amovie~11117898?title=Le+Chat+Chapeaut%C3%A9"], ["Spider-Man : Brand New Day", 2026, "https://image.tmdb.org/t/p/w342/y5XPLsWIYDihUi7AB99Pvwrc3nw.jpg", "/title/mewdew%3Am-969681?title=Spider-Man+%3A+Brand+New+Day"], ["L'Odyssée", 2026, "https://image.tmdb.org/t/p/w342/e0WY2Y5ED4KvAY1QXdroyMDHVwu.jpg", "/title/mewdew%3Am-1368337?title=L%27Odyss%C3%A9e"], ["Wildwood : La prophétie de la forêt", 2026, "https://image.tmdb.org/t/p/w500/ygksy1vwcudJLscSD0tk6cLJiIQ.jpg", "/title/lilystream%3Amovie~1791523?title=Wildwood+%3A+La+proph%C3%A9tie+de+la+for%C3%AAt"], ["Victorian Psycho", 2026, "https://image.tmdb.org/t/p/w342/hNa93P4GP6nxi5LybmIRvo1HMzZ.jpg", "/title/streamflix%3Amovie~11379486?title=Victorian+Psycho"], ["Mon beau-père, ma belle-fille et moi", 2026, "https://image.tmdb.org/t/p/w342/j66QF4oquvSMe9rb7A7x1JayG1a.jpg", "/title/fluxora%3Amovie~11400336?title=Mon+beau-p%C3%A8re%2C+ma+belle-fille+et+moi"], ["Just Play Dead", 2026, "https://image.tmdb.org/t/p/w342/e0WaDBrrBAMcq2stAXCR7rXEsiw.jpg", "/title/mivdor%3A90143755?title=Just+Play+Dead"], ["Closer 3 : L'un sans l'autre", 2026, "https://image.tmdb.org/t/p/w342/ysbSOBID2RpbisCQcU6wPp5iUI7.jpg", "/title/mivdor%3A90128800?title=Closer+3+%3A+L%27un+sans+l%27autre"], ["Digger", 2026, "https://image.tmdb.org/t/p/w500/56XB9VbqeevaJJ8osB5TEniSxjc.jpg", "/title/lilystream%3Amovie~11248832?title=Digger"], ["Felicidades", 2026, "https://image.tmdb.org/t/p/w342/rbZHQQ0FBpBZjSLeyWpHnGaZGgb.jpg", "/title/kalkov%3A3722832?title=Felicidades"], ["A Prayer for the Dying", 2026, "https://image.tmdb.org/t/p/w342/kSxGXegvxbi1HArfrjx6956J3H5.jpg", "/title/kalkov%3A3723244?title=A+Prayer+for+the+Dying"], ["De haut vol 2", 2026, "https://image.tmdb.org/t/p/w342/6XyqqjgKVB0qLNnQSPqYtTKpkp4.jpg", "/title/mivdor%3A90093905?title=De+haut+vol+2"], ["Au nom d'un autre", 2026, "https://image.tmdb.org/t/p/w500/25KobNlL95tUdQNxGSsKNybREYA.jpg", "/title/lilystream%3Amovie~11623160?title=Au+nom+d%27un+autre"]].map(([title, year, poster, path]) => ({ title, year, poster, href: fiche(path) })),
  },
];

/** Rangée « TV en direct » : logos affichés en gris, comme dans l'app. */
export const CHANNELS = [["Action (540p)", "https://i.imgur.com/Zv9VsVq.png", "/tv?url=https%3A%2F%2Fr.eu.cdn-redge.media%2Flivehls%2Foeu%2Fmt%2Flive%2Faction%2Flive.livx%2Fplaylist.m3u8"], ["Africa 24 (1080p)", "https://africa24tv.com/wp-content/uploads/2021/09/logo.png", "/tv?url=https%3A%2F%2Fafrica24.vedge.infomaniak.com%2Flivecast%2Fik%3Aafrica24%2Fmanifest.m3u8"], ["Africa 24 English (1080p)", "https://africa24tv.com/wp-content/uploads/2023/12/logo-Africa24TVEnglish.png", "/tv?url=https%3A%2F%2Fedge20.vedge.infomaniak.com%2Flivecast%2Fik%3Aafrica24english%2Fmanifest.m3u8"], ["Africa 24 Sport (1080p)", "https://i0.wp.com/africa24tv.com/wp-content/uploads/2023/12/LOGO-AFRICASPORT-4-HD-sans-fond.png?fit=512%2C107&ssl=1", "/tv?url=https%3A%2F%2Fafrica24.vedge.infomaniak.com%2Flivecast%2Fik%3Aafrica24sport%2Fmanifest.m3u8"], ["Alpe d'Huez TV (720p)", "https://i.imgur.com/090tCQ5.png", "/tv?url=https%3A%2F%2Fedge13.vedge.infomaniak.com%2Flivecast%2Fik%3Aadhtv%2Fmanifest.m3u8"], ["Antenne Reunion (720p)", "https://i.imgur.com/EPIMMaB.png", "/tv?url=https%3A%2F%2Flive-antenne-reunion.zeop.tv%2Flive%2Fc3eds%2Fantreunihd%2Fhls_fta%2Fantreunihd.m3u8%3Flocation%3DZEOP01"], ["beIN Sports 2 France", "https://i.imgur.com/vUJZSvs.png", "/tv?url=https%3A%2F%2Franapkz.site%2FRANAPKX73%2FMAXCDN9%2Fplay.php%3Fid%3D941422"], ["BFM2 (1080p)", "https://alloforfait.fr/wp-content/uploads/2024/03/logo-bfm2-300x200.jpg", "/tv?url=https%3A%2F%2Fd1ib1gsg71oarf.cloudfront.net%2Fv1%2Fmaster%2F3722c60a815c199d9c0ef36c5b73da68a62b09d1%2Fcc-scp7wda722jph%2FBFM2_FR.m3u8"], ["BFM TV (1080p)", "https://i.imgur.com/YJCcczD.png", "/tv?url=https%3A%2F%2Fn-5-2.eu.cdn-redge.media%2Flivehls%2Foeu%2Fmt%2Flive%2Fbfm_tv%2Flive.livx%2Fplaylist.m3u8"], ["Brionnais TV (720p)", "https://i.imgur.com/y94bhqX.jpg", "/tv?url=https%3A%2F%2Fstream2.mandarine.media%2Fbrionnaistv%2Fbrionnaistv%2Fplaylist.m3u8"], ["Canal 32 (1080p)", "https://i.imgur.com/lAsE6kN.png", "/tv?url=https%3A%2F%2Fcanal32-lineaire.b-cdn.net%2Fmaster.m3u8"], ["Cannes Lerins TV (1080p)", "https://i.imgur.com/atlgnum.png", "/tv?url=https%3A%2F%2Fvdo2.pro-fhi.net%3A3628%2Flive%2Fuppodsfqlive.m3u8"], ["Cine 666 by Pluto TV", "https://images.pluto.tv/channels/6823648580b2665220d9e69a/colorLogoPNG-1757404141.png", "/tv?url=https%3A%2F%2Fjmp2.uk%2Fplu-6823648580b2665220d9e69a.m3u8"], ["Cine Action by Pluto TV", "https://images.pluto.tv/channels/5f8ed1ff5c39700007e2204a/colorLogoPNG_1752228138963.png", "/tv?url=https%3A%2F%2Fjmp2.uk%2Fplu-5f8ed1ff5c39700007e2204a.m3u8"], ["Cine by Pluto TV", "https://images.pluto.tv/channels/5f8ed0f17564a300082b676a/colorLogoPNG_1775048900088.png", "/tv?url=https%3A%2F%2Fjmp2.uk%2Fplu-5f8ed0f17564a300082b676a.m3u8"], ["Cine Catastrophe by Pluto TV", "https://images.pluto.tv/channels/65a69ef53af63d000825e0ee/colorLogoPNG_1751272916058.png", "/tv?url=https%3A%2F%2Fjmp2.uk%2Fplu-65a69ef53af63d000825e0ee.m3u8"]].map(([name, logo, path]) => ({ name, logo, href: `${APP}${path}` }));
