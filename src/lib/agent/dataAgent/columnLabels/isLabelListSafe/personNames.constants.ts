/*
 * Words `looksLikePersonName` tells names from ordinary labels with. All
 * are written as `makeWordsFromColumnName` returns them: lower case, without
 * accents.
 */

/** Splits each block of space-separated words into its words. */
function _splitWords(blocks: readonly string[]): string[] {
  return blocks.flatMap((block) => {
    return block.trim().split(/\s+/u);
  });
}

/**
 * Common given names in the app's languages. Names that are also ordinary
 * words, such as Rosa, Grace, or Pilar, are left out.
 */
export const GIVEN_NAMES: ReadonlySet<string> = new Set(
  _splitWords([
    // Spanish and Portuguese
    `
    adriana alberto alejandra alejandro ana andrea andres antonia antonio
    beatriz bruno camila carlos carmen carolina claudia daniela diego
    eduardo elena enrique felipe fernanda fernando francisco gabriela
    gustavo hector isabel javier jimena joao jorge jose juan juana juliana
    leticia lucia luis luisa manuel marcos maria mariana marta martin mateus
    miguel monica natalia oscar pablo paula paulo pedro rafael raul ricardo
    roberto rodrigo sergio silvia sofia teresa thiago tiago valentina
    veronica
    `,
    // English
    `
    andrew anna anthony ashley barbara brian daniel david elizabeth emily
    emma george james jennifer jessica john joseph joshua karen kevin laura
    linda lisa margaret mary matthew michael michelle nancy patricia paul
    peter richard robert sandra sarah sophia steven susan thomas william
    `,
    // French
    `
    amelie antoine camille catherine christine etienne francois francoise
    guillaume isabelle jacques jean julien laurent marie mathieu michel
    monique nathalie nicolas olivier philippe pierre sophie sylvie
    `,
    // Swahili, and Arabic names in Latin letters
    `
    abdallah achieng ahmed aisha ali amina asha fatima fatuma halima hamisi
    hassan hussein ibrahim juma kamau khadija khaled mahmoud mariamu maryam
    mohamed mohammed muhammad mustafa mwanaisha mwangi njoroge odhiambo omar
    omari otieno rashid saidi salim wanjiku youssef yusuf zainab
    `,
    // Arabic
    `
    محمد احمد محمود مصطفى ابراهيم خالد فاطمة عايشة عاءشة مريم خديجة يوسف عمر
    علي حسين زينب سارة
    `,
  ]),
);

/** Lower-case words a person's name may hold between its capitalized ones. */
export const NAME_CONNECTORS: ReadonlySet<string> = new Set(
  _splitWords([
    `
    al bin bint da das de del der di do dos du e el ibn la las los van von y
    `,
  ]),
);

/** Personal titles that `looksLikePersonName` recognizes before a name. */
export const NAME_TITLES: ReadonlySet<string> = new Set(
  _splitWords([
    "dr dra doctor doctora docteur docteure doutor doutora",
    "ing ingeniero ingeniera eng engenheiro engenheira lic licenciado licenciada",
    "sr sra srta señor señora señorita senhor senhora senhorita",
    "mr mrs ms miss mx m mme mlle monsieur madame mademoiselle",
    "prof profa professor professora professeur professeure",
  ]),
);

/**
 * Words found in status, category, and place labels and never in a name, so
 * `Not Started` and `Centro Comunitario` are not taken for people.
 */
export const ORDINARY_LABEL_WORDS: ReadonlySet<string> = new Set(
  _splitWords([
    // Small words
    `
    a and by con em en et for from in na nao no non not of on or other otra
    otras otro otros outro outros autre autres para pas por pour sans sem
    sin the to with without ya wa kwa
    `,
    // Statuses
    `
    abierta abierto aberta aberto accepted active activa activo ativo ativa
    approved aprobada aprobado aprovado aprovada asignada asignado atendida
    atendido approval attente awaiting blocked cancelada cancelado canceled
    cancelled cerrada cerrado closed complete completed completada
    completado concluida concluido cours curso delayed delivered denied done
    draft duplicada duplicado duplicate escalated espera expired fechada
    fechado ferme finalizada finalizado hold inactive inactivo incomplete
    info informacion informacao information needs new nueva nuevo nova novo
    nouveau nouvelle open ouvert ouverte partial partially parcial pausada
    pausado pending pendente pendiente pendientes proceso processo progress
    progreso progresso received recibida recibido recebido rechazada
    rechazado rejected rejeitado reopened requiere resolved resuelta
    resuelto resolvido review reviewed revision revisao scheduled
    seguimiento sent started submitted suspended suspendida suspendido
    termine under unknown urgent urgente validated verified verificada
    verificado waiting
    `,
    // Kinds of things
    `
    access acopio agua alimentos analysis animal apoyo apoio area asistencia
    assistance assistencia ayuda aide ajuda basic business campaign
    capacitacion care cash category center centre centro clean cleanup
    clothing collection comida community complaint comunidad comunitaria
    comunitario consulta consultation consultoria development donacion
    donation economic eau education educacion educacao emergency emergencia
    energy environment equipment event evento family financial fiscal food
    formation funding general government group grupo health high home
    hospital housing human infrastructure internal external job kit legal
    local logistics low maintenance material materiales medical medicinal
    medium meeting mental national nutrition office oficina online organic
    organization organizacion outreach payment permanent personal physical
    planning plastic plastico point primary private privado problem program
    programa project proyecto propuesta protection proteccion public publica
    publico punto puntos queja reciclaje recoleccion recycling reporte
    report request research residuos rural safety salud school secondary
    security seguridad self service services servicio servicios shelter
    small social solicitud special sugerencia supplies support taller
    technical tecnica tecnico temporary temporal training transport
    transporte tree urban urbano visit visita voluntariado waste water work
    workshop youth
    `,
    // Kinds of places and directions
    `
    bay city ciudad coast county departamento district distrito east eastern
    este island islands islas lake metropolitana mountain municipio norte
    north northern occidental oeste oriental province provincia region
    republic republica river south southern state states sur united unidos
    valley valle west western zona zone
    `,
  ]),
);

/** Family names that rarely begin an ordinary Chinese word. */
const CHINESE_FAMILY_NAMES =
  "王李张張刘劉陈陳杨楊赵趙吴吳郑鄭孙孫郭邓鄧冯馮蒋蔣蔡彭吕呂魏薛潘袁曹董梁谢謝韩韓沈姚廖邹鄒陆陸崔邱秦徐";

/** Chinese given names `looksLikePersonName` matches alone or in full names. */
export const CHINESE_GIVEN_NAMES: readonly string[] = _splitWords([
  `
    伟 偉 芳 娜 敏 静 靜 丽 麗 强 強 磊 军 軍 勇 艳 艷 杰 傑 娟 涛 濤 霞 刚 剛 婷 玲 秀英 秀兰 秀蘭 秀珍 桂英 玉兰
    玉蘭 建国 建國 建华 建華 志强 志強 小明 美玲 淑芬
    `,
]);

/** A whole label that is a common Chinese full name, such as `王伟`. */
export const CHINESE_FULL_NAME_PATTERN = new RegExp(
  `^[${CHINESE_FAMILY_NAMES}](?:${CHINESE_GIVEN_NAMES.join("|")})$`,
  "u",
);
