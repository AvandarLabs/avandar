/*
 * Words in a column's name that mean its values may identify or describe a
 * person, or may be free text. English, Spanish, French, Portuguese, and
 * Swahili words are written as `makeWordsFromColumnName` returns them: lower
 * case, without accents. Arabic and Chinese terms go through the same
 * function where they are used.
 */

/** Splits each block of space-separated words into its words. */
function _splitWords(blocks: readonly string[]): string[] {
  return blocks.flatMap((block) => {
    return block.trim().split(/\s+/u);
  });
}

/** Beginnings of a word: `responsab` covers `responsable` and its plural. */
export const PRIVATE_COLUMN_WORD_STARTS: readonly string[] = _splitWords([
  // People, and the parts they play
  `
    surname firstname lastname fullname nickname username beneficiar client
    guardian applicant requester requestor recipient respondent contact
    assignee manager supervisor employee volunteer donor parent spouse
    witness victim author signature responsib nombre apellid responsab
    encargad solicitante usuari propietari titular emplead trabajador
    voluntari donante representante coordinador asignad conyuge espos testig
    firma persona prenom demandeur utilisateur utilisatrice proprietair
    titulaire employe benevole donateur tuteur tutor conjoint temoin auteur
    signataire personne gestionnaire sobrenome apelido responsav encarregad
    requerente utente funcionari doador conjuge testemunha assinatura pessoa
    gestor majina mteja wateja mwombaji waombaji mfadhili mnufaika wanufaika
    msimamizi mhusika wahusika mzazi wazazi mlezi mfanyakazi wafanyakazi
    mtumiaji watumiaji mmiliki shahidi mwandishi
    `,
  // Contact, address, and coordinates
  `
    email phone mobile telephone telefon whatsapp address street postal
    postcode location coordinat latitud longitud geolocat facebook instagram
    twitter website direccion domicili celular movil correo ubicacion
    coordenad residenc adress courriel domicile emplacement localis
    coordonne enderec morada logradouro telemovel telemove localizac anwani
    simu barua makazi
    `,
  // ID numbers
  `
    passport pasaport passeport passaport pasipoti identi cedula folio
    matricul expedient licen carnet document kitambulisho
    `,
  // Health
  `
    health diagnos disease disabilit medic patient pregnan symptom treatment
    vaccin allerg salud enfermed pacient discapac embaraz sintoma tratamient
    vacuna alergi sante maladie handicap traitement saude doenca deficienc
    gravid tratament vacina afya ugonjwa magonjwa mgonjwa ulemavu mimba
    dalili matibabu
    `,
  // Sensitive personal traits
  `
    gender ethnic nationalit religio birth marital orientat politic immigra
    genero sexo sexual nacimient nacionalid etnia etnic orientacion migrator
    sexe naissance ethni matrimonial nascimento jinsia kuzaliwa uraia kabila
    ndoa
    `,
  // Accounts and money a person has
  `
    account bank credit salar income cuenta banco tarjeta sueldo ingreso
    deuda compte banque salaire revenu cartao renda divida akaunti benki
    mshahara kipato
    `,
  // Free text
  `
    note comment description detail remark feedback message narrative
    summary suggestion coment observa descri detall detalh mensaje mensag
    resumen resumo sugerenc sugest remarque maelezo maoni ujumbe
    `,
]);

/** Whole words too short or too common as a beginning to match loosely. */
export const PRIVATE_COLUMN_WORDS: ReadonlySet<string> = new Set(
  _splitWords([
    // People
    `
    name names person people owner staff user users mother father madre
    padre nom noms mere pere nome nomes pai mae autor autora jina mama baba
    mtu watu saini
    `,
    // Contact, address, and coordinates
    `
    mail tel cel cell fax addr zip lat lng lon gps geo url link calle rue
    rua mtaa
    `,
    // ID numbers
    `
    id ids uuid guid ssn ein dni nif nie nit rut ruc rfc curp cui cpf cnpj
    rg cni nin nida
    `,
    // Health
    `
    hiv vih aids sida ukimwi
    `,
    // Sensitive personal traits
    `
    age ages sex race dob edad edades raza genre idade raca umri dini
    `,
    // Accounts
    `
    iban swift card debt dette conta deni
    `,
    // Free text
    `
    text texto texte bio nota notas
    `,
  ]),
);

/** Arabic and Chinese terms, matched anywhere in a column's name. */
export const PRIVATE_COLUMN_TERMS: readonly string[] = _splitWords([
  // Arabic: people
  `
    اسم أسماء مسؤول مسئول مستفيد عميل مقدم مستخدم موظف متطوع مريض والد زوج
    شاهد توقيع شخص صاحب مالك مشرف
    `,
  // Arabic: contact and address
  `
    عنوان هاتف جوال موبايل بريد إيميل موقع شارع سكن إحداثيات
    `,
  // Arabic: ID numbers, health, traits, accounts, and free text
  `
    هوية جواز رقم رخصة مرض صحة صحي تشخيص إعاقة علاج لقاح جنس عمر ميلاد ديانة
    عرقي حساب بنك مصرف راتب دخل بطاقة ملاحظ تعليق وصف تفاصيل رسالة
    `,
  // Chinese: people
  `
    名 姓 负责人 負責人 申请人 申請人 受益人 联系 聯絡 联络 客户 客戶 用户 用戶 员工 員工 人员 人員 志愿者 志願者 患者 病 父
    母 监护 監護 配偶 证人 證人 经办 經辦
    `,
  // Chinese: contact and address
  `
    地址 住址 电话 電話 手机 手機 邮 郵 微信 位置 坐标 座標 经度 經度 纬度 緯度 街道 门牌 門牌
    `,
  // Chinese: ID numbers, health, traits, accounts, and free text
  `
    身份 证件 證件 护照 護照 编号 編號 号码 號碼 诊断 診斷 健康 残疾 殘疾 怀孕 懷孕 症状 症狀 疫苗 治疗 治療 性别 性別 年龄
    年齡 出生 生日 国籍 國籍 民族 种族 種族 宗教 婚姻 政治 账 帳 银行 銀行 工资 工資 收入 卡号 卡號 备注 備註 说明 說明 描述
    评论 評論 意见 意見 反馈 反饋 详情 詳情 留言 内容 內容
    `,
]);
