// The writing guide at /codices/help: sections of static intro HTML plus examples, in English here and in
// Czech in CODEX_HELP_CS below (the guide's CZ/EN switch; codexHelpSections picks one). Each example's
// `src` is shown as written and rendered through the real codexMarkdown (see codexHelpHtml in codex.js),
// so what the guide shows is what a page does. A section with `snippets: true` also gets one example
// per entry of the editor's / menu (CODEX_SNIPPETS).
const CODEX_HELP = [
    {
        id: 'text',
        title: 'Text',
        intro: '<p>Pages are written in a small, safe subset of Markdown. A blank line starts a new paragraph and a single line break stays a line break. Anything else you type is shown as typed, so HTML tags do nothing. There are no tables, code blocks or strikethrough.</p>',
        examples: [
            { src: 'The mill burned down in the spring.\nNobody saw who lit it.\n\nBy summer the miller was gone.', note: 'Paragraphs and line breaks' },
            { src: 'The **Order of the Lantern** keeps *watch* over the pass, or so _they_ claim.', note: '**bold** and *italic* or _italic_ (bold may contain italic)' },
            { src: '# The Pass\nA short summary under the heading.\n\n## Dangers\n\n### Rockfalls\nWatch the upper road.', note: '# makes a large heading, ## a banded one, ### a smaller one. A heading goes on the first line of its paragraph.' },
            { src: '- Rope\n- Lantern oil\n- A map nobody trusts\n\n1. Climb\n2. Rest\n3. Descend', note: 'Lists start with -, * or 1.' },
            { src: '- A mithral crown\n  - Four points, each engraved\n    - Three holy symbols\n    - One banner\n  - A diamond in each point\n- A locked chest', note: 'Two spaces more put a line a level deeper. In the editor, Tab and Shift+Tab move list lines in and out.' },
            { src: '> "Never trust a quiet river."\n> Old miller\'s saying', note: 'Quotes start with >' },
            { src: 'Read the [travellers\' guide](https://example.com/guide) before you go.', note: 'Links to the web: http, https or mailto only. They open in a new tab.' },
            { src: 'Before the storm.\n\n---\n\nAfter the storm.', note: 'A line of three dashes alone is a divider' }
        ]
    },
    {
        id: 'links',
        title: 'Linking pages',
        intro: '<p>A codex is a small wiki: its pages point at each other, and the codex keeps track of what points where. Put a page\'s title or alias in double brackets to link to it. Links reach only the pages of the same codex, ignore capital letters and need the title on one line (no <code>[</code>, <code>]</code>, <code>#</code> or <code>|</code> inside it).</p>' +
            '<ul><li>Type <code>[[</code> in the editor and pick a page from the suggestions.</li>' +
            '<li>Select some words and press Ctrl+K (Cmd+K on a Mac) or the Link button. They become a link to the page of that title, or to a new page of that name.</li>' +
            '<li>A link to a page that does not exist yet is drawn dashed. Click it to create the page, or find it under Wanted pages. After you save a page with such links, a dialog offers to create them in one go.</li></ul>' +
            '<p>Every link also works backwards. A page lists the pages that link to it in its "Linked from" box, draws them in its Local graph, and offers to link plain mentions of its title under "Mentioned, not linked". Hover a link to see the start of its page without leaving yours. Graph view shows the whole codex, except journal entries and pages tagged <code>meta</code>: turn on "Journal and meta pages" in its Filters to see them too.</p>' +
            '<p>Rename a page from its More menu and the links to it in this codex are rewritten to the new title. Aliases (also in More) are other names a page answers to, like "the Stag" for The Gilded Stag: <code>[[the Stag]]</code> then leads there too.</p>' +
            '<p>To link to a part of a page, add <code>#</code> and one of its headings: <code>[[The Gilded Stag#Rooms]]</code> opens The Gilded Stag at its "Rooms" heading, and <code>[[#Rooms]]</code> leads to that heading on the page you are writing. Type <code>[[The Gilded Stag#</code> in the editor to pick from that page\'s headings, or hover a heading and click the <code>#</code> beside it to copy a link to it. Without a label the link reads "The Gilded Stag › Rooms". If the heading is renamed or removed, the link still opens the page, at the top: renaming a heading rewrites no links, while renaming the page keeps the part after the <code>#</code>. That is why a page title can\'t contain <code>#</code>.</p>',
        demos: [
            { src: '/static/img/guide/wiki-link-type.gif', width: 932, height: 400, alt: 'Typing [[Gil in the editor shows The Gilded Stag as a suggestion; Enter completes the link and the preview shows it.', caption: 'Type [[ and a few letters, then pick a page with Enter.' },
            { src: '/static/img/guide/wiki-link-selection.gif', width: 932, height: 400, alt: 'The words Mara Voss are selected and the Link button turns them into a link. Then Drowned Bell is selected and Ctrl+K makes it a dashed link to a page that does not exist yet.', caption: 'Select words, then press Link or Ctrl+K. A name with no page yet gives a dashed link.' },
            { src: '/static/img/guide/wiki-missing-pages.gif', width: 1180, height: 610, alt: 'A page is saved with a link to The Drowned Bell. A dialog offers to create it with a folder and a template; after Save and create the new page shows in the page tree and the link is solid.', caption: 'Save a page with links to missing pages and create them in one go.' },
            { src: '/static/img/guide/wiki-follow-link.gif', width: 932, height: 560, alt: 'Clicking the Stag on Brindle\'s page opens The Gilded Stag; further down, its Local graph and Linked from box show Brindle the Innkeeper.', caption: 'Follow a link, and the page you land on knows who links to it.' }
        ],
        examples: [
            { src: 'The [[Old Mill]] stands by the river.', note: 'A link to a page' },
            { src: 'Ask at [[The Gilded Stag|the inn]] about the [[Old Mill|mill]].', note: 'After a bar, the text shown instead of the title' },
            { src: 'Nobody has written [[The Hollow King]] yet.', note: 'A page that does not exist yet' },
            { src: 'Rooms are cheap at [[The Gilded Stag#Rooms]]; the rest is under [[#Prices]].', note: 'A link to a heading of another page, and to one on this page' }
        ]
    },
    {
        id: 'people',
        title: 'Mentioning people',
        intro: '<p>Type <code>@</code> in the editor and pick a user, or write their whole username, like <code>@roy</code>. It becomes a mention that keeps pointing at the same person whatever they call themselves later, and readers see their current name. Click it to open their profile. The <code>@</code> must be at the start of a line or after a space. Nobody is notified.</p>',
        examples: [
            { src: 'The map was drawn by @[Roy](roy).', note: 'A mention as the text keeps it, with the id of the user in round brackets' }
        ]
    },
    {
        id: 'pictures',
        title: 'Pictures',
        intro: '<p>Add a picture with the Add image button above the editor, by dropping a file on it or by pasting one (PNG, JPEG, WebP or GIF, up to 25 MB). Large pictures are scaled down and stored as JPEG, and location data is removed from photos. The editor inserts <code>![[name]]</code> for you. Write the embed by hand to place a picture that is already on the page.</p>' +
            '<p>After the name you can add options and a caption, split by <code>|</code>. Options are words from <b>small, medium, large, full</b> (size) and <b>left, center, right</b> (spot). The defaults are medium and right, and full is always centred. Options only matter for a picture alone on its line; text then wraps around it. Several pictures on lines of their own in a row form a gallery, and a picture inside a line of text is shown small, inline. When you can edit a page, a Layout button on each picture changes its size and spot for you.</p>',
        examples: [
            { src: '![[map.png]]\n\nText wraps around a medium picture on the right.', note: 'Just the picture' },
            { src: '![[map.png|The old road]]\n\nThe words after the name are the caption.', note: 'A caption' },
            { src: '![[map.png|small left|The old road]]\n\nA small picture on the left, with a caption.', note: 'Options, then a caption' },
            { src: '![[map.png|full|The valley at dawn]]', note: 'Full width, centred' },
            { src: '![[map.png|The north gate]]\n![[map.png|The south gate]]', note: 'Pictures one after another form a gallery' },
            { src: 'The seal ![[map.png]] was pressed into red wax.', note: 'Inside a line of text' }
        ]
    },
    {
        id: 'attachments',
        title: 'Attached files',
        intro: '<p>Files such as rulebooks, handouts and sheets are added in the Attachments box on a page (people with Edit only; PDF, images, Word, Excel, PowerPoint, OpenDocument, txt, md, csv, zip and mp3, up to 100 MB each). Write <code>![[rules.pdf]]</code> to link one in the text: it shows the name and the size. Words after the name become the label. PDFs and images open in the browser, everything else downloads.</p>' +
            '<p>A file name can only be used once on a page, pictures included. If the file has been removed, the text says "Attachment removed" with its name; uploading a file of that name again brings the link back.</p>',
        examples: [
            { src: 'Read ![[rules.pdf]] before the first session.', note: 'A file link' },
            { src: 'Read ![[rules.pdf|Player rules]] before the first session.', note: 'With a label' }
        ]
    },
    {
        id: 'lists',
        title: 'Live lists',
        intro: '<p>A line of its own made of <code>{{list ...}}</code> shows a box of matching pages that stays up to date as the codex changes. Options are <code>key:value</code> pairs (put a value in "quotes" if it has spaces), and with none the list shows every page. The page itself is left out. Lists are drawn when the page is shown, so they add no links, backlinks or graph lines.</p>' +
            '<ul><li><code>tag:name</code> only pages with that tag. Repeat it and a page must have all of them.</li>' +
            '<li><code>folder:Name</code> pages in any folder of that name, sub-folders included. <code>folder:Places/Inns</code> follows a path from the top.</li>' +
            '<li><code>links:here</code> pages that link to this one.</li>' +
            '<li><code>kind:lore</code>, <code>kind:timeline</code> or <code>kind:map</code></li>' +
            '<li><code>sort:title</code> (the default), <code>sort:updated</code> or <code>sort:created</code> (newest first)</li>' +
            '<li><code>limit:10</code> 1 to 200, 50 if you do not say. The box then says how many more there are.</li></ul>' +
            '<p>An option the list does not know is reported in the box. The examples below use made-up pages.</p>',
        examples: [
            { src: '{{list}}', note: 'Every page' },
            { src: '{{list tag:npc}}', note: 'Pages with a tag' },
            { src: '{{list folder:Places sort:updated limit:2}}', note: 'A folder, newest first, at most two' },
            { src: '{{list folder:Places/Inns}}', note: 'A folder path' },
            { src: '{{list kind:timeline}}', note: 'Only timelines' }
        ]
    },
    {
        id: 'templates',
        title: 'Templates',
        intro: '<p>A new page can start from a template: eight built-in ones (Session, Character, Place and so on) and any your codex has saved. Choose one in the New page dialog. Two placeholders are filled in once, when the page is made: <code>{{title}}</code> becomes the page\'s title and <code>{{date}}</code> the day, written like "Nov 22, 2026". Nothing else in braces changes.</p>' +
            '<p>The codex\'s language (Edit codex) decides the language of the built-in templates and how dates are written: a Czech codex gets "Sezení" and "22. 11. 2026". It changes new text only.</p>' +
            '<ul><li>To make a template, use "Save as template" in a page\'s More menu, or Templates in the codex\'s left nav (people with Edit only).</li>' +
            '<li>A folder can start its new pages from a template: open the folder\'s menu and choose "New pages start from…". Pages made inside it, or in its sub-folders, preselect that template.</li></ul>',
        examples: [
            { src: '# {{title}}\n\nWritten on {{date}}.', note: 'A template body. The page "The Old Mill" gets this text with the title and day filled in.' }
        ]
    },
    {
        id: 'menu',
        title: 'The / menu',
        intro: '<p>While writing, type <code>/</code> at the start of a line or after a space to open a menu of snippets, then keep typing to narrow it down and press Enter. The Insert / button above the editor opens the same menu. Below are the snippets, with what each puts in the page. The menu also offers today\'s date and, for every template that has <code>##</code> headings, "{template name} headings", which inserts just those headings. The menu is always in English; in a Czech codex the text it inserts is Czech.</p>',
        snippets: true,
        examples: []
    },
    {
        id: 'timelines',
        title: 'Timeline pages',
        intro: '<p>A timeline is a page of dated events, newest at the top, under a short intro. Choose Timeline as the type in the New page dialog; the type can\'t be changed later. Edit writes the intro as on any page, and the events are added on the page itself.</p>' +
            '<ul><li><b>Add event</b> asks for a date and either a page or a title. Link a page and the event takes its title and shows the start of its text, so renaming the page renames the event. Leave the page out and write a title for an event that needs no page of its own, or tick "Create a page for it" to make one from the Event template (in a top-level Events folder if there is one).</li>' +
            '<li>The year is required, the month and day are optional. Events in the same year are grouped under it, and long gaps are marked ("85 years earlier").</li>' +
            '<li>Each event has an Edit link to change its date, link or title, or delete it. Events save at once and are not part of the page\'s History.</li>' +
            '<li><b>Calendar…</b> in the More menu names the months and the era, for a world with its own calendar: with months Thaw, Seedfall, Highsun, Harvest, Mists… and the era AR, the 3rd day of the 5th month of 1187 reads "3 Mists 1187 AR". A year before the era is written as a negative number, such as -40, and is shown with the "before era" name.</li>' +
            '<li>The Jump to box lists the timeline\'s years. A page linked from an event shows an "On the timeline" box that leads back to it.</li></ul>',
        demos: [
            { src: '/static/img/guide/timeline-add-event.gif', width: 932, height: 760, alt: 'Add event opens a dialog; typing gild finds The Gilded Stag, the date 9 Mists 1243 is entered, and the new event appears at the top of the timeline with a preview of the page.', caption: 'Add an event that links a page, then hover it for a preview.' }
        ],
        examples: []
    },
    {
        id: 'maps',
        title: 'Map pages',
        intro: '<p>A map is a page with one zoomable picture and pins on it. Choose Map as the type in the New page dialog; a new map asks for its picture (PNG, JPEG, WebP or GIF, up to 25 MB; pictures wider or taller than 6000 pixels are scaled down and stored as JPEG). A map has no text of its own, but it has a title, aliases, tags, a folder and attachments like any page. Drag to move around, scroll or use + and − to zoom, and Full screen fills the window (Esc goes back).</p>' +
            '<ul><li><b>Add pin</b>, then click the place (or move the map under the cross and press Enter). In the dialog either link a page of the codex, and the pin takes its title, or give the pin a name and a short description. Pick an icon and a colour. "Create a page for it" makes an article for the pin in the map\'s folder.</li>' +
            '<li>Click a pin to see its description, or the start of its linked page with an Open page button. People who can edit also get Edit, Move and Delete there. A page that a pin links to shows an "On the map" box that opens the map at that pin.</li>' +
            '<li>The Pins box lists every pin, with a search, and the icons in use. Click an icon there to hide or show its pins (for you only).</li>' +
            '<li><b>Set scale…</b> in the More menu: click two points and type how far apart they are, in any unit (km, leagues, days…). A scale bar then appears, and the <b>Ruler</b> measures a route for everyone. Nothing measured is saved.</li>' +
            '<li><b>Replace image…</b> swaps the picture for a new one; the pins keep their places. History lists every change to the pins, with Undo, and the older pictures, with Restore.</li></ul>',
        demos: [
            { src: '/static/img/guide/map-add-pin.gif', width: 751, height: 754, alt: 'Add pin, a click on the coast, then a dialog: the name Smugglers\' cove, a description, the Cave icon and the colour Teal. The new pin appears and its preview opens; then the Port Aster pin shows the start of its linked page and Open page.', caption: 'Add a pin, then open a pin that links a page.' }
        ],
        examples: []
    },
    {
        id: 'keys',
        title: 'Shortcuts',
        intro: '<ul><li><kbd>/</kbd> jumps to the search box, when you are not typing in a field.</li>' +
            '<li><kbd>n</kbd> opens a quick note, when you can edit and are not typing in a field.</li>' +
            '<li><kbd>Ctrl</kbd>+<kbd>K</kbd> (<kbd>Cmd</kbd>+<kbd>K</kbd> on a Mac) in the editor links the selected words.</li>' +
            '<li><kbd>Esc</kbd> closes menus and dialogs.</li></ul>',
        examples: []
    }
];

// The guide's own words around the sections, per language (the CZ/EN switch in the guide's header).
const CODEX_HELP_UI = {
    en: { title: 'Writing guide', sub: 'How to write a page. Each example shows what you type and what the page makes of it.', toc: 'Sections of the guide', write: 'You write', get: 'You get' },
    cs: { title: 'Průvodce psaním', sub: 'Jak psát stránky. Každý příklad ukazuje, co napíšeš a co z toho stránka udělá.', toc: 'Části průvodce', write: 'Napíšeš', get: 'Dostaneš' }
};

// The Czech guide, by section id. It replaces a section's title, intro and examples; demos keep their GIF
// (which shows the English interface) and take the alt text and caption by position. The interface is
// English only, so the buttons and boxes it names stay English, in quotes. Examples link the Czech
// made-up pages of codexHelpHtml and write dates as a Czech codex does (no-break spaces).
const CODEX_HELP_CS = {
    text: {
        title: 'Text',
        intro: '<p>Stránky se píšou v malé, bezpečné podmnožině Markdownu. Prázdný řádek začíná nový odstavec a jednoduchý konec řádku zůstane koncem řádku. Všechno ostatní se ukáže tak, jak to napíšeš, takže HTML značky nic nedělají. Tabulky, bloky kódu ani přeškrtnutí tu nejsou.</p>',
        examples: [
            { src: 'Mlýn na jaře vyhořel.\nNikdo neviděl, kdo ho zapálil.\n\nV létě už byl mlynář pryč.', note: 'Odstavce a konce řádků' },
            { src: 'Nad průsmykem *bdí* **Řád lucerny**, nebo to aspoň _sami_ tvrdí.', note: '**tučně** a *kurzívou* nebo _kurzívou_ (tučný text smí obsahovat kurzívu)' },
            { src: '# Průsmyk\nKrátké shrnutí pod nadpisem.\n\n## Nebezpečí\n\n### Padající kamení\nPozor na horní cestu.', note: '# dělá velký nadpis, ## nadpis s pruhem, ### menší. Nadpis patří na první řádek svého odstavce.' },
            { src: '- Lano\n- Olej do lucerny\n- Mapa, které nikdo nevěří\n\n1. Vyšplhat\n2. Odpočinout si\n3. Sestoupit', note: 'Seznamy začínají -, * nebo 1.' },
            { src: '- Mithrilová koruna\n  - Čtyři cípy, každý s rytinou\n    - Tři svaté symboly\n    - Jeden prapor\n  - V každém cípu diamant\n- Zamčená truhla', note: 'O dvě mezery víc posunou řádek o úroveň hlouběji. V editoru posouvá řádky seznamu dovnitř a ven Tab a Shift+Tab.' },
            { src: '> „Tichá voda břehy mele.“\n> Staré mlynářské rčení', note: 'Citace začínají >' },
            { src: 'Než vyrazíš, přečti si [průvodce pro poutníky](https://example.com/guide).', note: 'Odkazy na web: jen http, https nebo mailto. Otevřou se v nové kartě.' },
            { src: 'Před bouří.\n\n---\n\nPo bouři.', note: 'Řádek jen ze tří pomlček je oddělovač' }
        ]
    },
    links: {
        title: 'Odkazy mezi stránkami',
        intro: '<p>Kodex je malá wiki: jeho stránky na sebe odkazují a kodex si pamatuje, co kam vede. Odkaz uděláš tak, že název stránky nebo její alias napíšeš do dvojitých hranatých závorek. Odkazy vedou jen na stránky stejného kodexu, nezáleží v nich na velkých písmenech a název musí být na jednom řádku (bez <code>[</code>, <code>]</code>, <code>#</code> a <code>|</code>).</p>' +
            '<ul><li>Napiš v editoru <code>[[</code> a vyber stránku z nabídky.</li>' +
            '<li>Označ pár slov a stiskni Ctrl+K (na Macu Cmd+K) nebo tlačítko „Link“. Ze slov se stane odkaz na stránku s tímhle názvem, nebo na novou stránku toho jména.</li>' +
            '<li>Odkaz na stránku, která ještě neexistuje, je čárkovaný. Klikni na něj a stránku založíš, nebo ji najdi ve „Wanted pages“. Když uložíš stránku s takovými odkazy, dialog nabídne založit je všechny najednou.</li></ul>' +
            '<p>Každý odkaz funguje i pozpátku. Stránka ukazuje stránky, které na ni odkazují, v rámečku „Linked from“, kreslí je v „Local graph“ a pod „Mentioned, not linked“ nabízí udělat odkazy z míst, kde se její název objevuje jen jako text. Když na odkaz najedeš myší, uvidíš začátek stránky, kam vede, a zůstaneš přitom na své. „Graph view“ ukáže celý kodex kromě zápisů z deníku tažení a stránek se štítkem <code>meta</code>: ty uvidíš, když v jeho „Filters“ zapneš „Journal and meta pages“.</p>' +
            '<p>Stránku přejmenuješ v menu „More“ a odkazy na ni se v tomhle kodexu přepíšou na nový název. Aliasy (taky v „More“) jsou další jména, na která stránka slyší, třeba „Jelen“ pro U Zlatého jelena: pak tam vede i <code>[[Jelen]]</code>. Na skloňování ale aliasy nepotřebuješ, k tomu je text za svislou čarou (viz příklady).</p>' +
            '<p>Na část stránky odkážeš tak, že za název přidáš <code>#</code> a jeden z jejích nadpisů: <code>[[U Zlatého jelena#Pokoje]]</code> otevře U Zlatého jelena u nadpisu „Pokoje“ a <code>[[#Pokoje]]</code> vede na ten nadpis na stránce, kterou právě píšeš. Když v editoru napíšeš <code>[[U Zlatého jelena#</code>, nabídnou se nadpisy té stránky; odkaz na nadpis zkopíruješ taky znakem <code>#</code>, který se vedle nadpisu objeví, když na něj najedeš myší. Bez textu za svislou čarou se odkaz ukáže jako „U Zlatého jelena › Pokoje“. Když nadpis někdo přejmenuje nebo smaže, odkaz pořád otevře stránku, jen nahoře: přejmenování nadpisu žádné odkazy nepřepíše, přejmenování stránky část za <code>#</code> zachová. Proto název stránky nesmí obsahovat <code>#</code>.</p>',
        demos: [
            { alt: 'Po napsání [[Gil v editoru se nabídne stránka The Gilded Stag; Enter odkaz dokončí a náhled ho ukáže.', caption: 'Napiš [[ a pár písmen, pak vyber stránku Enterem.' },
            { alt: 'Slova Mara Voss jsou označená a tlačítko Link z nich udělá odkaz. Pak se označí Drowned Bell a Ctrl+K z nich udělá čárkovaný odkaz na stránku, která ještě neexistuje.', caption: 'Označ slova a stiskni „Link“ nebo Ctrl+K. Jméno, které ještě nemá stránku, dá čárkovaný odkaz.' },
            { alt: 'Uloží se stránka s odkazem na The Drowned Bell. Dialog nabídne ji založit se složkou a šablonou; po Save and create se nová stránka objeví ve stromu stránek a odkaz je plný.', caption: 'Ulož stránku s odkazy na chybějící stránky a založ je všechny najednou.' },
            { alt: 'Kliknutí na the Stag na stránce Brindle the Innkeeper otevře The Gilded Stag; níž její Local graph a rámeček Linked from ukazují Brindle the Innkeeper.', caption: 'Jdi po odkazu a stránka, kam dorazíš, ví, kdo na ni odkazuje.' }
        ],
        examples: [
            { src: 'U řeky stojí [[Starý mlýn]].', note: 'Odkaz na stránku' },
            { src: 'Sejdeme se u [[Starý mlýn|Starého mlýna]], pak zajdeme [[U Zlatého jelena|k Jelenovi]].', note: 'Za svislou čarou text, který se ukáže místo názvu. Hodí se na skloňování: odkaz vede na stránku a text sedí do věty.' },
            { src: '[[Dutý král]] zatím nikdo nenapsal.', note: 'Stránka, která ještě neexistuje' },
            { src: 'Levné pokoje mají [[U Zlatého jelena#Pokoje]], zbytek je pod [[#Ceny]].', note: 'Odkaz na nadpis jiné stránky a na nadpis téhle stránky' }
        ]
    },
    people: {
        title: 'Zmínky o lidech',
        intro: '<p>Napiš v editoru <code>@</code> a vyber uživatele, nebo napiš celé jeho uživatelské jméno, třeba <code>@roy</code>. Vznikne zmínka, která pořád ukazuje na stejného člověka, ať si později říká jakkoli, a čtenáři vidí jeho aktuální jméno. Kliknutím na ni otevřeš jeho profil. <code>@</code> musí být na začátku řádku nebo za mezerou. Nikomu nepřijde žádné upozornění.</p>',
        examples: [
            { src: 'Autor mapy: @[Roy](roy).', note: 'Zmínka tak, jak ji uchovává text, s id uživatele v kulatých závorkách' }
        ]
    },
    pictures: {
        title: 'Obrázky',
        intro: '<p>Obrázek přidáš tlačítkem „Add image“ nad editorem, přetažením souboru do editoru nebo vložením ze schránky (PNG, JPEG, WebP nebo GIF, nejvýš 25 MB). Velké obrázky se zmenší a uloží jako JPEG a z fotek se odstraní údaje o poloze. Editor za tebe vloží <code>![[název]]</code>. Ručně napsaným vložením umístíš obrázek, který už na stránce je.</p>' +
            '<p>Za název můžeš přidat volby a popisek, oddělené <code>|</code>. Volby jsou anglická slova <b>small, medium, large, full</b> (velikost) a <b>left, center, right</b> (umístění). Výchozí je medium a right a full je vždycky na střed. Volby platí jen pro obrázek, který je na řádku sám; text ho pak obtéká. Několik obrázků za sebou, každý na vlastním řádku, tvoří galerii, a obrázek uprostřed řádku textu se ukáže malý, přímo v řádku. Když stránku můžeš upravovat, má každý obrázek tlačítko „Layout“, které velikost a umístění změní za tebe.</p>',
        examples: [
            { src: '![[mapa.png]]\n\nText obtéká středně velký obrázek vpravo.', note: 'Jen obrázek' },
            { src: '![[mapa.png|Stará cesta]]\n\nSlova za názvem jsou popisek.', note: 'Popisek' },
            { src: '![[mapa.png|small left|Stará cesta]]\n\nMalý obrázek vlevo, s popiskem.', note: 'Volby, pak popisek' },
            { src: '![[mapa.png|full|Údolí za svítání]]', note: 'Na celou šířku, na střed' },
            { src: '![[mapa.png|Severní brána]]\n![[mapa.png|Jižní brána]]', note: 'Obrázky za sebou tvoří galerii' },
            { src: 'Pečeť ![[mapa.png]] byla vtisknutá do červeného vosku.', note: 'Uprostřed řádku textu' }
        ]
    },
    attachments: {
        title: 'Přiložené soubory',
        intro: '<p>Soubory jako pravidla, handouty nebo deníky postav se přidávají v rámečku „Attachments“ na stránce (jen s právem Edit; PDF, obrázky, Word, Excel, PowerPoint, OpenDocument, txt, md, csv, zip a mp3, každý nejvýš 100 MB). V textu na soubor odkážeš zápisem <code>![[pravidla.pdf]]</code>: ukáže se název a velikost. Slova za názvem se stanou popiskem odkazu. PDF a obrázky se otevřou v prohlížeči, všechno ostatní se stáhne.</p>' +
            '<p>Každý název souboru může být na stránce jen jednou, obrázky se počítají taky. Když soubor někdo odstraní, text ukáže „Attachment removed“ s jeho názvem; když soubor stejného jména nahraješ znovu, odkaz se vrátí.</p>',
        examples: [
            { src: 'Před prvním sezením si přečti ![[pravidla.pdf]].', note: 'Odkaz na soubor' },
            { src: 'Před prvním sezením si přečti ![[pravidla.pdf|Pravidla pro hráče]].', note: 'S popiskem' }
        ]
    },
    lists: {
        title: 'Živé seznamy',
        intro: '<p>Samostatný řádek <code>{{list ...}}</code> ukáže rámeček odpovídajících stránek, který zůstává aktuální, jak se kodex mění. Volby jsou dvojice <code>klíč:hodnota</code> s anglickými klíči (hodnotu s mezerami dej do "uvozovek"); bez voleb seznam ukáže všechny stránky. Stránka sama v seznamu není. Seznamy se kreslí až při zobrazení stránky, takže nepřidávají odkazy, zpětné odkazy ani čáry v grafu.</p>' +
            '<ul><li><code>tag:název</code> jen stránky s tímhle štítkem. Když ho zopakuješ, stránka musí mít všechny.</li>' +
            '<li><code>folder:Název</code> stránky v jakékoli složce toho jména, včetně podsložek. <code>folder:Místa/Hostince</code> jde po cestě od nejvyšší úrovně.</li>' +
            '<li><code>links:here</code> stránky, které odkazují sem.</li>' +
            '<li><code>kind:lore</code>, <code>kind:timeline</code> nebo <code>kind:map</code> (článek, časová osa, mapa)</li>' +
            '<li><code>sort:title</code> (výchozí), <code>sort:updated</code> nebo <code>sort:created</code> (nejnovější první)</li>' +
            '<li><code>limit:10</code> 1 až 200, bez něj 50. Rámeček pak řekne, kolik dalších ještě je.</li></ul>' +
            '<p>Volbu, kterou seznam nezná, rámeček ohlásí. Příklady níž používají smyšlené stránky.</p>',
        examples: [
            { src: '{{list}}', note: 'Všechny stránky' },
            { src: '{{list tag:npc}}', note: 'Stránky se štítkem' },
            { src: '{{list folder:Místa sort:updated limit:2}}', note: 'Složka, nejnovější první, nejvýš dvě' },
            { src: '{{list folder:Místa/Hostince}}', note: 'Cesta ke složce' },
            { src: '{{list kind:timeline}}', note: 'Jen časové osy' }
        ]
    },
    templates: {
        title: 'Šablony',
        intro: '<p>Nová stránka může začít ze šablony: z osmi vestavěných (Sezení, Postava, Místo a další) nebo z těch, které si uložil tvůj kodex. Vybereš ji v dialogu „New page“. Dva zástupné texty se vyplní jednou, při založení stránky: <code>{{title}}</code> se změní na název stránky a <code>{{date}}</code> na dnešní den, v českém kodexu ve tvaru „22.&nbsp;11.&nbsp;2026“. Nic jiného ve složených závorkách se nemění.</p>' +
            '<p>Jazyk kodexu (v „Edit codex“) určuje jazyk vestavěných šablon a zápis dat: český kodex dostane šablonu „Sezení“ a datum „22.&nbsp;11.&nbsp;2026“, anglický „Session“ a „Nov 22, 2026“. Týká se jen nového textu; co už je napsané, se nezmění.</p>' +
            '<ul><li>Šablonu vytvoříš přes „Save as template“ v menu „More“ na stránce, nebo v „Templates“ v levém panelu kodexu (jen s právem Edit).</li>' +
            '<li>Složka může zakládat nové stránky ze šablony: otevři menu složky a zvol „New pages start from…“. Stránky založené v ní nebo v jejích podsložkách pak mají tu šablonu předvybranou.</li></ul>',
        examples: [
            { src: '# {{title}}\n\nZapsáno {{date}}.', note: 'Text šablony. Stránka „Starý mlýn“ z ní dostane tenhle text s vyplněným názvem a dnem.' }
        ]
    },
    menu: {
        title: 'Nabídka /',
        intro: '<p>Při psaní napiš <code>/</code> na začátku řádku nebo za mezerou a otevře se nabídka úryvků; dalším psaním ji zúžíš a Enter úryvek vloží. Stejnou nabídku otevře tlačítko „Insert /“ nad editorem. Níž jsou všechny úryvky a co který vloží do stránky. Nabídka nabízí taky dnešní datum a pro každou šablonu s nadpisy <code>##</code> položku „{název šablony} headings“, která vloží jen ty nadpisy. Nabídka je vždycky anglicky, takže hledej anglická slova (třeba <code>/person</code>); v českém kodexu ale vkládá český text, jak ukazují příklady.</p>'
    },
    timelines: {
        title: 'Časové osy',
        intro: '<p>Časová osa je stránka s datovanými událostmi, nejnovější nahoře, pod krátkým úvodem. V dialogu „New page“ zvol typ „Timeline“; později už ho změnit nejde. „Edit“ upravuje úvod jako na každé stránce a události se přidávají přímo na stránce.</p>' +
            '<ul><li><b>„Add event“</b> se zeptá na datum a buď na stránku, nebo na název. Když připojíš stránku, událost převezme její název a ukáže začátek jejího textu, takže přejmenováním stránky přejmenuješ i událost. Pro událost, která vlastní stránku nepotřebuje, stránku vynech a napiš název. Nebo zaškrtni „Create a page for it“ a stránka vznikne ze šablony Událost (v anglickém kodexu Event), ve složce Události nebo Events na nejvyšší úrovni, pokud taková je.</li>' +
            '<li>Rok je povinný, měsíc a den ne. Události ze stejného roku se seskupí pod něj a dlouhé mezery se vyznačí („85 years earlier“).</li>' +
            '<li>Každá událost má odkaz „Edit“, kterým změníš datum, stránku nebo název, nebo ji smažeš. Události se ukládají hned a do historie stránky („History“) nepatří.</li>' +
            '<li><b>„Calendar…“</b> v menu „More“ pojmenuje měsíce a letopočet, pro svět s vlastním kalendářem: s měsíci Tání, Setba, Slunovrat, Žně, Mlhy… a letopočtem „p. K.“ se 3. den 5. měsíce roku 1187 ukáže jako „3 Mlhy 1187 p. K.“. Rok před začátkem letopočtu se píše jako záporné číslo, třeba -40, a ukáže se se jménem pro dobu před letopočtem („před K.“).</li>' +
            '<li>Rámeček „Jump to“ ukazuje roky časové osy. Stránka připojená k události má rámeček „On the timeline“, který vede zpátky na ni.</li></ul>',
        demos: [
            { alt: 'Add event otevře dialog; po napsání gild se najde The Gilded Stag, zadá se datum 9 Mists 1243 a nová událost se objeví nahoře na časové ose s náhledem stránky.', caption: 'Přidej událost s odkazem na stránku a pak na ni najeď myší pro náhled.' }
        ]
    },
    maps: {
        title: 'Mapy',
        intro: '<p>Mapa je stránka s jedním obrázkem, který jde přibližovat, a se špendlíky na něm. V dialogu „New page“ zvol typ „Map“; nová mapa si řekne o obrázek (PNG, JPEG, WebP nebo GIF, nejvýš 25 MB; obrázky širší nebo vyšší než 6000 pixelů se zmenší a uloží jako JPEG). Mapa nemá vlastní text, ale má název, aliasy, štítky, složku a přílohy jako každá stránka. Tažením se po ní posouváš, kolečkem nebo + a − přibližuješ a „Full screen“ ji roztáhne na celé okno (Esc vrátí zpět).</p>' +
            '<ul><li><b>„Add pin“</b>, pak klikni na místo (nebo posuň mapu tak, aby místo bylo pod křížkem, a stiskni Enter). V dialogu buď připoj stránku kodexu a špendlík převezme její název, nebo mu dej jméno a krátký popis. Vyber ikonu a barvu. „Create a page for it“ založí pro špendlík článek ve složce mapy.</li>' +
            '<li>Kliknutím na špendlík uvidíš jeho popis, nebo začátek připojené stránky s tlačítkem „Open page“. Kdo může upravovat, má tam i „Edit“, „Move“ a „Delete“. Stránka, na kterou špendlík odkazuje, má rámeček „On the map“, který otevře mapu u toho špendlíku.</li>' +
            '<li>Rámeček „Pins“ ukazuje všechny špendlíky s vyhledáváním a ikony, které se na mapě používají. Kliknutím na ikonu její špendlíky skryješ nebo zase ukážeš (jen sobě).</li>' +
            '<li><b>„Set scale…“</b> v menu „More“: klikni na dva body a napiš, jak daleko jsou od sebe, v jakýchkoli jednotkách (km, míle, dny cesty…). Pak se objeví měřítko a <b>„Ruler“</b> změří trasu komukoli. Nic naměřeného se neukládá.</li>' +
            '<li><b>„Replace image…“</b> vymění obrázek za nový; špendlíky zůstanou na svých místech. „History“ ukazuje každou změnu špendlíků s „Undo“ a starší obrázky s „Restore“.</li></ul>',
        demos: [
            { alt: 'Add pin, kliknutí na pobřeží a dialog: jméno Smugglers\' cove, popis, ikona Cave a barva Teal. Nový špendlík se objeví a otevře se jeho náhled; pak špendlík Port Aster ukáže začátek připojené stránky a Open page.', caption: 'Přidej špendlík a pak otevři špendlík, který odkazuje na stránku.' }
        ]
    },
    keys: {
        title: 'Klávesové zkratky',
        intro: '<ul><li><kbd>/</kbd> skočí do vyhledávání, když zrovna nepíšeš do pole.</li>' +
            '<li><kbd>n</kbd> otevře rychlou poznámku, když můžeš upravovat a nepíšeš do pole.</li>' +
            '<li><kbd>Ctrl</kbd>+<kbd>K</kbd> (na Macu <kbd>Cmd</kbd>+<kbd>K</kbd>) v editoru udělá z označených slov odkaz.</li>' +
            '<li><kbd>Esc</kbd> zavře nabídky a dialogy.</li></ul>'
    }
};

// The / menu's snippets in the Czech guide: the label stays (the menu is English), the description is
// Czech, and the example shows what a Czech codex inserts (the snippet's cs text, or this sample).
const CODEX_HELP_SNIPPETS_CS = {
    Person: { detail: 'jméno, role, po čem touží, kde žije', sample: '**Jméno:** Brindle\n**Role:** Hostinský\n**Touží po:** klidné zimě\n**Žije v:** [[U Zlatého jelena]]' },
    Callout: { detail: 'citovaná poznámka, která vynikne' },
    'Loot list': { detail: 'nadpis a tři odrážky' },
    'Live list': { detail: 'stránky podle štítku, stále aktuální' },
    Divider: { detail: 'čára přes celou stránku' }
};

// The guide's sections in a language ('en' or 'cs'), before the examples are rendered.
function codexHelpSections(lang) {
    return CODEX_HELP.map((sec) => {
        const examples = sec.snippets
            ? CODEX_SNIPPETS.map((s) => {
                const cs = lang === 'cs' ? CODEX_HELP_SNIPPETS_CS[s.label] || {} : null;
                if (!cs) return { src: s.text, note: s.label + ': ' + s.detail, sample: s.sample };
                const text = s.cs ? s.cs.text : s.text;
                return { src: text, note: s.label + ': ' + (cs.detail || s.detail), sample: cs.sample || (s.cs ? undefined : s.sample) };
            })
            : sec.examples;
        const t = lang === 'cs' ? CODEX_HELP_CS[sec.id] : null;
        if (!t) return { ...sec, examples };
        return {
            ...sec,
            title: t.title,
            intro: t.intro,
            demos: (sec.demos || []).map((d, i) => ({ ...d, ...((t.demos || [])[i] || {}) })),
            examples: sec.snippets ? examples : t.examples || examples
        };
    });
}
