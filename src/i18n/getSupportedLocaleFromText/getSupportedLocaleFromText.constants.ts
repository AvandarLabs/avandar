/** Splits a list of words into a set, so the lists below read as plain text. */
function _makeWordSet(words: string): ReadonlySet<string> {
  return new Set(words.trim().split(/\s+/u));
}

/**
 * Everyday words of each language `getSupportedLocaleFromText` can tell apart
 * by its words. A word used by several languages is listed under each of them,
 * so it favors none.
 *
 * `unsupported` holds common words of languages the app has no translations
 * for. Text that matches those best has no supported locale.
 */
export const LANGUAGE_WORDS = {
  en: _makeWordSet(`
    the of and to in is are was were how many much what which who where
    when why show me make it by for with my our we i you did do does can
    get got each every that this these those as an a on from now add only
    most all had have has there please than their them they be or if not
    your at more then just plus per non die
  `),
  es: _makeWordSet(`
    el la los las de del y e o en es son era fue fueron cuantos cuantas
    cuanto cuanta cuántos cuántas cuánto cuánta que qué cual cuál cuales
    cuáles quien quién donde dónde cuando cuándo por para con mi mis
    nuestro nuestra nos un una unos unas cada este esta esto estos estas
    eso esa al a mas más hay tiene tienen no solo sólo ahora haz hazlo
    hazme agrega añade muestra muestrame muéstrame muéstramelo dame quiero
    necesito estan están puedes ponlo como cómo sin ya todos todas todo
    entre desde hasta se su sus le les lo ese hoy ayer tu tus ha han ser
    está si sí pero mes
  `),
  pt: _makeWordSet(`
    o a os as de do da dos das e ou em no na nos nas é são era foi foram
    quantos quantas quanto quanta que qual quais quem onde quando por para
    com meu minha nosso nossa um uma uns umas cada este esta isto isso
    essa esse ao à às mais há tem têm não só agora faça faz adicione
    mostre mostra me quero preciso estão está como sem já todos todas tudo
    entre desde até se seu sua lhe pelo pela você hoje ontem ser mas num
    numa
  `),
  fr: _makeWordSet(`
    le la les de du des et ou en est sont était combien que qui quel
    quelle quels quelles où quand par pour avec mon ma mes notre nos un
    une chaque ce cet cette ces ça au aux plus il elle y a ont seulement
    maintenant fais montre montrez ajoute donne je tu vous nous veux
    besoin sans tous toutes tout entre depuis se son sa ses leur dans sur
    avons ne pas moi à été être votre vos si mais non
  `),
  sw: _makeWordSet(`
    ya wa za la cha vya na ni kwa katika kwenye ngapi mangapi wangapi nini
    gani nani wapi lini kila hii hizi hiyo huu hili haya sasa ongeza
    onyesha tu zaidi yote wote zote nataka nahitaji jumla bila au pia
    tangu hadi yetu wetu kama kuna mimi sisi nipe fanya hakuna yako wako
    lako zako hapa huo ili kwamba bado baada kabla si
  `),
  unsupported: _makeWordSet(`
    der die das und ist sind nicht nach für wie viele wir haben mir zeig
    zeige ein eine einen mit von auf aus bitte im den dem il gli che per
    non sono quanti quante quanto di della dei delle nel con una mostra
    ogni ho abbiamo het een van hoeveel hebben niet voor ons wij laat zien
    elke og ikke hvor mange att och är inte hur många ile jest nie dla
    pokaż yang dan berapa untuk dari tampilkan setiap
  `),
} as const satisfies Record<string, ReadonlySet<string>>;

/** A key of `LANGUAGE_WORDS`. */
export type ScoredLanguage = keyof typeof LANGUAGE_WORDS;

/**
 * Spellings that reinforce a language once at least one of its common words
 * matches, and how many extra points each one is worth.
 */
export const SPELLING_CLUES: ReadonlyArray<{
  language: ScoredLanguage;
  pattern: RegExp;
  points: number;
}> = [
  { language: "es", pattern: /[ñ¿¡]/iu, points: 2 },
  { language: "es", pattern: /ci[oó]n(es)?(?!\p{L})/iu, points: 1 },
  { language: "pt", pattern: /[ãõ]/iu, points: 2 },
  { language: "pt", pattern: /(ção|ções|ães)(?!\p{L})/iu, points: 1 },
  { language: "fr", pattern: /[œèëîïùû]/iu, points: 1 },
  { language: "fr", pattern: /\b[ldjnmcs]['’]\p{L}/iu, points: 1 },
  { language: "fr", pattern: /qu['’]/iu, points: 1 },
  { language: "unsupported", pattern: /[äöüßåøæłşğışčřžőű]/iu, points: 2 },
];

/** Letters Persian and Urdu use and Arabic does not. */
export const NON_ARABIC_LETTERS = /[پچژگکیےٹڈڑںھہ]/u;

/** Characters only Traditional Chinese uses, from the app's own copy. */
export const TRADITIONAL_ONLY_CHARACTERS =
  /[們個這國總數顯圖區請對時會來後開關題與為長門間單點線條資應該過還進選現經無幾種業專嗎週報體檔庫儲讀寫篩將標儀發錄試問沒記類權稱設僅編碼從員層詢離檢訪導鏈敗狀連項組確態計轉議動換結認頁戶復輸處簽鍵當電變備義繪視邊軸隱級覽圍獲網隊續達顏預號許團閉郵錯暫給誤傳頭務賬讓則須機詞貼響帶閱費啟構規適塊]/gu;

/** Characters only Simplified Chinese uses, from the app's own copy. */
export const SIMPLIFIED_ONLY_CHARACTERS =
  /[个们这国总数显图区请对时会来开关题与为长门间单点线条资应该过还进选现经无几种业专吗报体档库储读写筛将标仪发录试问没记类权称设仅编码从员层询离检访导链败状连项组确态计转议动换结认页户复输处签键当电变备义绘视边轴隐级览围获网队续达颜预号许团闭邮错暂给误传头务账让则须机词贴响带阅费启构规适块]/gu;
