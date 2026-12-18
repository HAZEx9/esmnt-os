// Quasar · designed and built by Haze
import type { Person } from './people'
import { addDays, fromYmd, pad2, ymd } from './dates'

/* HR documents: the seven Arabic templates from the template review, filled from what is on
   file. A template is plain text with {{field}} slots, so wording can change without touching
   the page that prints it. The text is read line by line:
     # title                 the heading
     ## heading              a heading inside the text (an article of the contract)
     | a | b |               a row of boxes side by side
     sign: a // b | c // d   the signature boxes at the foot; // starts a new line in a box
     > text                  small print (the witnesses line)
     ?[key=value] text       only when that field has that value (several [..] must all hold)
     ---page                 a new page (the contract's annex and data consent)
     anything else           a paragraph; an empty line is a gap
   Every slot a template uses must be one of its fields, which hrdocs.test.ts checks. */

export type DocKind = 'contract' | 'failed_probation' | 'warning' | 'termination' | 'non_renewal' | 'clearance' | 'certificate'

/** what HR keeps on file for each person, beyond the directory (table hr_files) */
export interface HrFile {
  person_id: string
  employee_no: string | null
  name_ar: string
  title_ar: string
  department: string
  id_number: string
  nationality: string
  address: string
  contract_start: string | null
  contract_end: string | null
  probation_end: string | null
  rest_day: string
  id_doc_path: string | null
}

/** a document as printed and kept (table hr_documents) */
export interface HrDoc {
  id: string
  person_id: string
  kind: DocKind
  doc_no: string
  title: string
  fields: Record<string, string>
  warning_id: string | null
  delivery: '' | 'signed' | 'refused'
  scan_path: string | null
  issued_on: string
  issued_by: string | null
  created_at: string
}

/* The employer on every document. The three names are not known yet: they print as dotted
   lines until they are set here, and each document lets HR type them. */
export const COMPANY = {
  name: 'TUNGSTEN FOR SOFTWARE AND ARTIFICAL INTELLIGANCE LLC',   // TODO: the Arabic legal name
  line: 'عمّان، الأردن',   // TODO: registration and national establishment numbers
  /** the brand name on the letterhead, and the website in the footer */
  brand: 'ESMNT',
  web: 'esmnt.com',
  signatory: '',      // اسم المفوض بالتوقيع
  hrOfficer: '',      // اسم مسؤول الموارد البشرية
  dpo: '',            // اسم مسؤول حماية البيانات وبريده
}

/* ---------------------------------------------------------------- the lists */
/** the violations in the internal regulations approved by the Ministry of Labour */
export const VIOLATIONS = [
  'الإخلال بمواعيد الدوام (الحضور والمغادرة)', 'الغياب عن العمل بدون عذر أو إذن', 'التواجد في غير الأماكن المخصصة للعمل',
  'تعمد تخفيض الإنتاج أو جودته', 'النوم المتعمد أثناء أوقات الدوام', 'التشاجر في أماكن العمل', 'الادعاء الكاذب بالمرض',
  'عدم التقيد بالزي أو بالمظهر اللائق', 'التلاعب في إثبات الحضور والانصراف', 'التعامل بطريقة غير لائقة مع العملاء',
  'استعمال أدوات وأجهزة العمل لأغراض شخصية', 'إساءة استعمال المعدات أو الأدوات عن قصد أو إهمال',
  'رفض تنفيذ تعليمات وأوامر العمل بما لا يخالف القوانين والأنظمة', 'مخالفة أخرى واردة في النظام الداخلي (تُذكر في الوصف)',
] as const
/** the warning's level; a written notice (تنبيه خطي) is the documented verbal warning and does not count */
export const LEVELS = ['تنبيه خطي', 'الإنذار الأول', 'الإنذار الثاني', 'الإنذار الثالث والنهائي'] as const
export const NEXT_STEPS = ['الإنذار الأول', 'الإنذار الثاني', 'الإنذار الثالث والنهائي', 'إنهاء الخدمة وفق المادة (28/د) من قانون العمل'] as const
export const GROUNDS = [
  'المادة (28/د): مخالفة النظام الداخلي للشركة بعد إنذاره خطياً مرتين',
  'المادة (28/هـ): الغياب دون سبب مشروع أكثر من عشرة أيام متتالية أو أكثر من عشرين يوماً متقطعة خلال السنة',
  'المادة (28/ب): عدم الوفاء بالالتزامات المترتبة عليه بموجب عقد العمل',
  'المادة (28/ج): ارتكاب خطأ نشأ عنه خسارة مادية جسيمة للشركة',
  'المادة (28/و): إفشاء الأسرار الخاصة بالعمل',
  'المادة (28/أ): انتحال شخصية غيره أو تقديم شهادات أو وثائق مزورة',
  'المادة (28/ز): صدور حكم قضائي قطعي بجناية أو بجنحة ماسة بالشرف والأخلاق العامة',
  'المادة (28/ح): الوجود أثناء العمل في حالة سكر بيّن أو تحت تأثير مادة مخدرة',
  'المادة (28/ط): الاعتداء أثناء العمل أو بسببه بالضرب أو التحقير',
] as const
export const EXIT_REASONS = ['استقالة الموظف', 'انتهاء مدة العقد', 'إنهاء الخدمة من الشركة', 'عدم اجتياز فترة التجربة', 'اتفاق الفريقين'] as const
export const CERT_TYPES = ['إثبات عمل', 'شهادة خبرة'] as const
export const REST_DAYS = ['الجمعة', 'السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'] as const
const YES_NO = ['لا', 'نعم'] as const

/** the level a written warning should be, from how many live written warnings they already have */
export const levelFor = (prior: number) => LEVELS[Math.min(3, prior + 1)]
/** what happens if it happens again: the next level up */
export const nextStepFor = (level: string) => NEXT_STEPS[Math.max(0, LEVELS.indexOf(level as typeof LEVELS[number]))]

/* ---------------------------------------------------------------- the templates */
export interface DocField {
  key: string
  label: string
  type?: 'text' | 'date' | 'number' | 'textarea' | 'select'
  options?: readonly string[]
  /** filled by Quasar; shown but not typed */
  auto?: boolean
}
export interface DocTemplate {
  kind: DocKind
  /** the name in the app, in English like the rest of the app */
  name: string
  /** the title printed on the document */
  title: string
  /** the letter in its number: W-2026-004 */
  prefix: string
  /** runs over as many pages as it needs (the contract); everything else is held to one page */
  flow?: boolean
  fields: DocField[]
  body: string
}

const F = {
  doc_no: { key: 'doc_no', label: 'Document number', auto: true },
  date: { key: 'date', label: 'Date issued', type: 'date' },
  employee_no: { key: 'employee_no', label: 'Employee number' },
  name: { key: 'name', label: 'Name (Arabic, four parts)' },
  title: { key: 'title', label: 'Job title (Arabic)' },
  department: { key: 'department', label: 'Department (Arabic)' },
  signatory: { key: 'signatory', label: 'Signing for the company' },
  id_number: { key: 'id_number', label: 'National or passport number' },
  contract_start: { key: 'contract_start', label: 'Contract start', type: 'date' },
  contract_end: { key: 'contract_end', label: 'Contract end', type: 'date' },
  probation_end: { key: 'probation_end', label: 'Probation ends', type: 'date' },
  hire_date: { key: 'hire_date', label: 'Started work', type: 'date' },
  service_end: { key: 'service_end', label: 'Service ends', type: 'date' },
  salary: { key: 'salary', label: 'Monthly salary (JOD)', type: 'number' },
} satisfies Record<string, DocField>
const WHO: DocField[] = [F.doc_no, F.date, F.employee_no, F.name, F.title, F.department]

const HEAD = `| اسم الموظف: {{name}} | الرقم الوظيفي: {{employee_no}} |
| المسمى الوظيفي: {{title}} | القسم: {{department}} |`
const FOR_CO = 'عن الشركة // الاسم: {{signatory}} // التوقيع والختم: .................... // التاريخ: {{date}}'
const RECEIPT = 'استلام الموظف // أقرّ باستلام نسخة من هذا الكتاب، وتوقيعي يعني الاستلام فقط. // التوقيع: .................... // التاريخ: ....................'
const WITNESSES = '> في حال رفض الموظف التوقيع: شاهد (1): ................ التوقيع: ............ شاهد (2): ................ التوقيع: ............'

export const TEMPLATES: Record<DocKind, DocTemplate> = {
  contract: {
    kind: 'contract', name: 'Fixed-term contract', title: 'عقد عمل محدد المدة', prefix: 'C', flow: true,
    fields: [...WHO, F.signatory, { key: 'nationality', label: 'Nationality (Arabic)' }, F.id_number,
      { key: 'address', label: 'Address' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
      F.contract_start, F.contract_end, F.probation_end, F.salary,
      { key: 'shift', label: 'Shift' }, { key: 'rest_day', label: 'Weekly day off', type: 'select', options: REST_DAYS },
      { key: 'dpo', label: 'Data protection contact (name and email)' }],
    body: `# عقد عمل محدد المدة
| رقم العقد: {{doc_no}} | تاريخ التوقيع: {{date}} |
الفريق الأول (الشركة): شركة نبض الإرث لمراكز الاتصال ذ.م.م، رقم التسجيل 85782، الرقم الوطني للمنشأة 200217945، عنوانها عمّان، ويمثلها في التوقيع على هذا العقد {{signatory}}.
الفريق الثاني (الموظف): {{name}}، الجنسية: {{nationality}}، الرقم الوطني أو رقم جواز السفر: {{id_number}}، العنوان: {{address}}، الهاتف: {{phone}}، البريد الإلكتروني: {{email}}، الرقم الوظيفي: {{employee_no}}.
لما كانت الشركة ترغب في تعيين الموظف لديها، ولما كان الموظف يقرّ بأنه مؤهل للعمل وراغب فيه، فقد اتفق الفريقان وهما بكامل الأهلية على ما يلي:
## المادة (1): المقدمة
تُعدّ مقدمة هذا العقد وملحق السرية والموافقة على معالجة البيانات المرفقان به جزءاً لا يتجزأ منه.
## المادة (2): الوظيفة ومكان العمل
1. يعمل الموظف لدى الشركة بوظيفة {{title}} في قسم {{department}}، ويلتزم بأداء عمله بنفسه وبأمانة وعناية، وبتنفيذ تعليمات الشركة المتعلقة بالعمل ضمن حدود القانون.
2. مكان العمل هو مقر الشركة في عمّان. وللشركة تكليف الموظف بعمل آخر أو نقله إلى موقع آخر لها داخل محافظة العاصمة، على ألّا يختلف العمل الجديد اختلافاً بيّناً عن طبيعة عمله المتفق عليه وألّا يمسّ ذلك بأجره.
## المادة (3): مدة العقد
1. هذا العقد محدد المدة، يبدأ بتاريخ {{contract_start}} وينتهي بتاريخ {{contract_end}}، وينتهي من تلقاء نفسه بانتهاء مدته دون حاجة إلى إشعار أو إنذار.
2. لا يُجدَّد هذا العقد إلا باتفاق خطي يوقعه الفريقان قبل انتهاء مدته، ويُحدَّد في الاتفاق تاريخ انتهاء المدة الجديدة.
## المادة (4): فترة التجربة
1. تُعدّ المدة من تاريخ بدء العقد حتى {{probation_end}} فترة تجربة للتحقق من كفاءة الموظف وإمكاناته للقيام بالعمل، على ألّا تزيد في جميع الأحوال على ثلاثة أشهر.
2. يحق للشركة خلال فترة التجربة إنهاء هذا العقد دون إشعار أو تعويض، ويستحق الموظف أجره عن أيام عمله حتى تاريخ الإنهاء.
3. إذا استمر الموظف في عمله بعد انتهاء فترة التجربة، استمر العقد حتى نهاية مدته المحددة في المادة (3)، وتُحسب فترة التجربة ضمن مدة خدمته.
## المادة (5): الأجر
1. يتقاضى الموظف راتباً شهرياً إجمالياً مقداره {{salary}} ديناراً أردنياً، يُدفع بحوالة إلى حسابه البنكي خلال مدة لا تزيد على سبعة أيام من تاريخ استحقاقه.
2. تُصرف العمولات والحوافز والمكافآت، إن وجدت، وفق سياسة الشركة المبلّغة للموظف خطياً، ولا تُعدّ حقاً مكتسباً إلا ضمن شروط تلك السياسة.
3. لا يُقتطع من أجر الموظف إلا اشتراكات الضمان الاجتماعي وضريبة الدخل والسلف التي استلمها وما يجيزه قانون العمل أو النظام الداخلي المصدّق.
## المادة (6): ساعات العمل والعمل الإضافي
1. ساعات العمل ثماني ساعات يومياً وثمانٍ وأربعون ساعة أسبوعياً ضمن وردية {{shift}}، تتخللها ساعة استراحة لا تُحسب من ساعات العمل. وللشركة تعديل الوردية بحسب حاجة العمل مع إبلاغ الموظف قبل وقت كافٍ.
2. يوم العطلة الأسبوعية المدفوعة الأجر هو {{rest_day}}.
3. لا يُعتدّ بأي عمل إضافي إلا إذا كُلّف به الموظف بموافقة خطية مسبقة من الشركة وقبِل به. ويتقاضى عنه أجراً لا يقل عن (125%) من أجره المعتاد، ولا يقل عن (150%) إذا كان العمل في يوم العطلة الأسبوعية أو في أيام الأعياد والعطل الرسمية، وفق المادة (59) من قانون العمل.
## المادة (7): الإجازات
1. الإجازة السنوية: أربعة عشر يوماً مدفوعة الأجر عن كل سنة خدمة، تصبح واحداً وعشرين يوماً إذا أمضى الموظف خمس سنوات متصلة لدى الشركة. وإذا لم تبلغ خدمته سنة كاملة استحق إجازة بنسبة المدة التي عملها. يُحدَّد موعد الإجازة بالاتفاق مع الشركة بحسب مقتضيات العمل.
2. الإجازة المرضية: أربعة عشر يوماً مدفوعة الأجر في السنة بناءً على تقرير من طبيب تعتمده الشركة، تُجدَّد أربعة عشر يوماً أخرى مدفوعة الأجر إذا كان الموظف نزيل أحد المستشفيات أو بناءً على تقرير لجنة طبية تعتمدها الشركة. وعلى الموظف إبلاغ مسؤوله المباشر بغيابه المرضي في أول يوم منه وتقديم التقرير الطبي فور عودته.
3. يستحق الموظف الأعياد والعطل الرسمية بأجر كامل، وسائر الإجازات المنصوص عليها في قانون العمل، ومنها إجازة الأمومة وإجازة الأبوة، وفق شروطها القانونية.
## المادة (8): الضمان الاجتماعي
تُسجّل الشركة الموظف لدى المؤسسة العامة للضمان الاجتماعي اعتباراً من تاريخ مباشرته العمل، وتُقتطع حصته من الاشتراكات من أجره الشهري وفق قانون الضمان الاجتماعي.
## المادة (9): التزامات الموظف
يلتزم الموظف بما يلي:
1. التقيد بمواعيد الدوام وبالنظام الداخلي للشركة المصدّق من وزارة العمل وبالسياسات والتعليمات المبلّغة له.
2. المحافظة على أجهزة الشركة وأدواتها وحساباتها وأنظمتها، واستعمالها لأغراض العمل فقط، وإعادتها بحالة سليمة عند طلبها أو عند انتهاء عمله.
3. التعامل باحترام ومهنية مع العملاء والزملاء والمسؤولين.
4. عدم العمل لدى أي جهة منافسة للشركة، وعدم ممارسة أي عمل آخر يتعارض مع مصلحتها أو مع ساعات دوامه، طوال مدة هذا العقد.
5. إبلاغ الشركة خطياً بأي تغيير في عنوانه أو بيانات الاتصال به أو في أي من بياناته المقدمة عند التعيين خلال أسبوع من حدوثه.
6. الإفصاح للشركة عن أي تضارب في المصالح فور علمه به.
## المادة (10): السرية والملكية الفكرية
1. يلتزم الموظف بأحكام ملحق السرية المرفق بهذا العقد خلال مدة العقد وبعد انتهائه.
2. كل ما ينتجه الموظف أثناء عمله أو بسببه من مواد أو نصوص أو بيانات أو برامج أو أساليب عمل يكون ملكاً للشركة وحدها.
## المادة (11): المخالفات والإجراءات التأديبية
لا تُتخذ بحق الموظف أي إجراءات تأديبية إلا عن مخالفة منصوص عليها في لائحة الجزاءات المصدّقة من وزارة العمل، وبعد سماع أقواله، وخلال المدد المحددة في المادة (48) من قانون العمل. وللموظف حق الاعتراض على الإجراء لدى مفتش العمل خلال أسبوع من تاريخ تبلّغه به.
## المادة (12): انتهاء العقد
1. ينتهي هذا العقد بانتهاء مدته، أو باتفاق الفريقين خطياً على إنهائه، أو بوفاة الموظف أو عجزه عن العمل بتقرير طبي من المرجع المختص.
2. للشركة إنهاء العقد دون إشعار في الحالات المحددة حصراً في المادة (28) من قانون العمل، وللموظف ترك العمل دون إشعار في الحالات المحددة في المادة (29) منه.
3. إذا أنهى أحد الفريقين العقد قبل انتهاء مدته في غير الحالات التي يجيزها القانون أو هذا العقد، طُبّقت أحكام المادة (26) من قانون العمل.
4. تُصرف للموظف عند انتهاء عمله أجوره المستحقة وبدل رصيد إجازاته السنوية غير المستعملة وسائر مستحقاته خلال سبعة أيام من تاريخ انتهاء عمله، وعليه تسليم كل ما بعهدته من ممتلكات الشركة ووثائقها.
5. تمنح الشركة الموظف عند انتهاء خدمته، بناءً على طلبه، شهادة خدمة تبيّن اسمه ونوع عمله وتاريخ التحاقه بالعمل وتاريخ انتهاء خدمته.
## المادة (13): التبليغات
تُعدّ العناوين وأرقام الهواتف والبريد الإلكتروني المبينة في مطلع هذا العقد عناوين معتمدة للتبليغ بين الفريقين ما لم يُبلَّغ الفريق الآخر خطياً بتغييرها.
## المادة (14): أحكام عامة
1. تسري أحكام قانون العمل الأردني والأنظمة الصادرة بمقتضاه على كل ما لم يرد عليه نص في هذا العقد، وكل شرط في هذا العقد يمنح الموظف حقاً أقل مما يقرره القانون يُستعاض عنه بحكم القانون.
2. لا يُعدَّل هذا العقد إلا بملحق خطي يوقعه الفريقان.
3. تختص محاكم عمّان بالنظر في أي نزاع ينشأ عن هذا العقد.
4. حُرّر هذا العقد من أربع عشرة مادة ومن نسختين أصليتين، استلم كل فريق نسخة منه بعد أن قرأه وفهم مضمونه.
sign: ${FOR_CO} | الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................
---page
# ملحق السرية وعدم الإفشاء
هذا الملحق جزء من عقد العمل رقم {{doc_no}} بين شركة نبض الإرث لمراكز الاتصال ذ.م.م والموظف {{name}}، الرقم الوظيفي {{employee_no}}.
1. المعلومات السرية: تعني كل معلومة غير معلنة يطّلع عليها الموظف بسبب عمله، مكتوبة كانت أو شفهية أو إلكترونية، وتشمل: بيانات عملاء الشركة وعملائهم وبياناتهم الشخصية والمالية، قوائم العملاء والأسعار والعقود، نصوص المكالمات وتسجيلاتها، أساليب العمل والتدريب، الأنظمة والبرامج وكلمات المرور، وبيانات موظفي الشركة ورواتبهم.
2. عدم الإفشاء والاستعمال: يلتزم الموظف بألّا يفشي المعلومات السرية لأي شخص غير مخوّل داخل الشركة أو خارجها، وبألّا يستعملها إلا لأغراض عمله ولمصلحة الشركة.
3. بيانات العملاء: لا يجوز للموظف تدوين بيانات العملاء أو تصويرها أو نسخها أو إرسالها خارج أنظمة الشركة بأي وسيلة، ولا الاحتفاظ بها بعد انتهاء الحاجة إليها في العمل.
4. الأجهزة والأدوات: لا يجوز نقل معلومات الشركة إلى أجهزة أو حسابات أو بريد إلكتروني شخصي، ولا إدخالها في أي برامج أو أدوات إلكترونية، بما فيها أدوات الذكاء الاصطناعي، لم تعتمدها الشركة خطياً. ويلتزم الموظف بالمحافظة على سرية كلمات المرور وعدم مشاركتها.
5. الإبلاغ: يلتزم الموظف بإبلاغ الشركة فوراً عن أي إفشاء أو فقدان أو وصول غير مصرح به إلى المعلومات السرية، أو عن أي اشتباه بذلك.
6. الإعادة والإتلاف: عند انتهاء عمله أو عند طلب الشركة، يعيد الموظف كل ما بحوزته من وثائق وأجهزة ومواد تحتوي معلومات سرية، ويحذف ما قد يوجد منها على أجهزته الشخصية، ويؤكد ذلك خطياً عند الطلب.
7. المدة: يبقى التزام السرية قائماً طوال مدة العمل وبعد انتهائه لأي سبب كان، ما دامت المعلومات غير معلنة.
8. عدم الاستقطاب: يلتزم الموظف لمدة سنة واحدة بعد انتهاء عمله بألّا يستقطب، لنفسه أو لغيره، عملاء الشركة الذين تعامل معهم أو موظفيها.
9. الاستثناءات: لا يشمل هذا الالتزام المعلومات التي أصبحت معلنة دون خطأ من الموظف، ولا ما يوجب القانون أو جهة قضائية أو رسمية مختصة الإفصاح عنه، على أن يبلّغ الشركة بذلك مسبقاً متى أمكن.
10. الإخلال: إفشاء الأسرار الخاصة بالعمل يجيز للشركة إنهاء العقد دون إشعار وفق المادة (28/و) من قانون العمل، مع حقها في المطالبة بالتعويض عن الضرر الذي يثبت أنه لحق بها.
sign: ${FOR_CO} | الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................
---page
# موافقة على معالجة البيانات الشخصية
أنا الموقع أدناه {{name}}، الرقم الوظيفي {{employee_no}}، أوافق صراحةً على ما يلي:
1. البيانات: أن تجمع الشركة بياناتي الشخصية وتعالجها، وهي: بيانات الهوية وصورة عنها، بيانات الاتصال والعنوان، رقم الحساب البنكي، بيانات الضمان الاجتماعي، سجلات الدوام والأداء، وتسجيلات مكالمات العمل والمراسلات على أنظمة الشركة.
2. الأغراض: إدارة التوظيف والعقود، صرف الرواتب، التسجيل في الضمان الاجتماعي، ضبط الجودة والتدريب، والوفاء بالتزامات الشركة القانونية.
3. المدة: طوال مدة عملي لدى الشركة، وبعد انتهائه للمدة التي يوجبها القانون، ثم تُتلف البيانات أو تُحجب هويتي فيها.
4. مكان الحفظ: أعلم أن بياناتي تُحفظ في نظام الشركة الإلكتروني المستضاف على خوادم خارج المملكة قد لا يتوافر فيها مستوى الحماية المقرر في المملكة، وأوافق على نقلها إليها.
5. الإفصاح: لا تُفصح الشركة عن بياناتي لعملائها أو لأي طرف آخر، إلا للجهات الرسمية والبنك في الحدود التي يقتضيها القانون وصرف الأجر.
6. حقوقي: لي حق الاطلاع على بياناتي والحصول على نسخة منها وتصحيحها وطلب محوها وسحب موافقتي، بطلب خطي إلى {{dpo}}، ولا يترتب على ممارستي أياً من هذه الحقوق أي جزاء.
sign: الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................`,
  },

  failed_probation: {
    kind: 'failed_probation', name: 'Failed probation', title: 'كتاب عدم اجتياز فترة التجربة', prefix: 'P',
    fields: [...WHO, F.signatory, F.contract_start, F.probation_end, { key: 'last_day', label: 'Last working day', type: 'date' }],
    body: `# كتاب عدم اجتياز فترة التجربة
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${HEAD}
السيد/ة {{name}} المحترم/ة،
بالإشارة إلى عقد العمل الموقع معكم بتاريخ {{contract_start}}، وإلى المادة (3) منه والمادة (35) من قانون العمل، نبلغكم بأن الشركة قررت عدم استمراركم في العمل وإنهاء العقد خلال فترة التجربة التي تنتهي بتاريخ {{probation_end}}.
يكون آخر يوم عمل لكم هو {{last_day}}. تُصرف لكم أجوركم عن أيام عملكم حتى ذلك التاريخ خلال سبعة أيام بحوالة بنكية، ونرجو تسليم كل ما بعهدتكم من ممتلكات الشركة في آخر يوم عمل.
نشكركم على جهودكم ونتمنى لكم التوفيق.
sign: ${FOR_CO} | ${RECEIPT}
${WITNESSES}`,
  },

  warning: {
    kind: 'warning', name: 'Written warning', title: 'إنذار خطي', prefix: 'W',
    fields: [...WHO,
      { key: 'level', label: 'Warning type', type: 'select', options: LEVELS },
      { key: 'violation', label: 'Violation', type: 'select', options: VIOLATIONS },
      { key: 'violation_date', label: 'Date of the violation', type: 'date' },
      { key: 'clause', label: 'Clause in the internal regulations' },
      { key: 'details', label: 'What happened (two lines at most)', type: 'textarea' },
      { key: 'hearing_date', label: 'Heard on', type: 'date' },
      { key: 'next_step', label: 'If it happens again', type: 'select', options: NEXT_STEPS },
      { key: 'prior', label: 'Earlier warnings on file' },
      { key: 'issuer_name', label: 'Issued by (name)' }, { key: 'issuer_title', label: 'Issued by (title)' }],
    body: `# إنذار خطي
| رقم الإنذار: {{doc_no}} | تاريخ الإصدار: {{date}} |
${HEAD}
نوع الإنذار: {{level}}
المخالفة: {{violation}}
| تاريخ المخالفة: {{violation_date}} | البند في النظام الداخلي: {{clause}} |
وصف موجز لما حدث: {{details}}
الإنذارات السابقة: {{prior}}
الغرض من هذا الإنذار لفت انتباهكم إلى المخالفة المذكورة أعلاه حتى تتخذوا الإجراء التصحيحي فوراً. سُمعت أقوالكم بتاريخ {{hearing_date}} قبل إصدار هذا الإنذار، ويُحفظ في ملفكم.
الإجراء المطلوب: عدم تكرار المخالفة المذكورة أعلاه.
في حال التكرار: {{next_step}}
لكم حق الاعتراض على هذا الإجراء لدى مفتش العمل خلال أسبوع واحد من تاريخ تبلّغكم به.
sign: مُصدر الإنذار // الاسم: {{issuer_name}} // الصفة: {{issuer_title}} // التوقيع: .................... | استلام الموظف // ناقش معي مُصدر الإنذار ما ورد أعلاه واستلمت نسخة منه. // التوقيع: .................... // التاريخ: ....................
${WITNESSES}`,
  },

  termination: {
    kind: 'termination', name: 'Termination', title: 'كتاب إنهاء خدمات', prefix: 'T',
    fields: [...WHO, F.signatory, F.service_end,
      { key: 'ground', label: 'Ground (Labour Law Art. 28)', type: 'select', options: GROUNDS },
      { key: 'facts', label: 'The facts and their date', type: 'textarea' },
      { key: 'w1_no', label: 'First warning number' }, { key: 'w1_date', label: 'First warning date', type: 'date' },
      { key: 'w2_no', label: 'Second warning number' }, { key: 'w2_date', label: 'Second warning date', type: 'date' }],
    body: `# كتاب إنهاء خدمات
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${HEAD}
السيد/ة {{name}} المحترم/ة،
نبلغكم بأن الشركة قررت إنهاء خدماتكم لديها اعتباراً من {{service_end}}، استناداً إلى:
{{ground}}
الوقائع: {{facts}}
?[ground=${GROUNDS[0]}] الإنذارات السابقة: الإنذار رقم {{w1_no}} بتاريخ {{w1_date}}، والإنذار رقم {{w2_no}} بتاريخ {{w2_date}}.
تُصرف لكم أجوركم حتى تاريخ انتهاء الخدمة وبدل رصيد إجازاتكم السنوية غير المستعملة خلال سبعة أيام بحوالة بنكية. نرجو تسليم كل ما بعهدتكم من ممتلكات الشركة، ويبقى التزامكم بالسرية قائماً بعد انتهاء الخدمة.
sign: ${FOR_CO} | ${RECEIPT}
${WITNESSES}`,
  },

  non_renewal: {
    kind: 'non_renewal', name: 'Non-renewal', title: 'كتاب عدم تجديد العقد', prefix: 'N',
    fields: [...WHO, F.signatory, F.contract_start, F.contract_end],
    body: `# كتاب عدم تجديد العقد
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${HEAD}
السيد/ة {{name}} المحترم/ة،
بالإشارة إلى عقد العمل محدد المدة الموقع معكم بتاريخ {{contract_start}}، نبلغكم بأن العقد ينتهي بانتهاء مدته بتاريخ {{contract_end}} وأن الشركة لن تجدده، ويكون ذلك التاريخ آخر يوم عمل لكم.
تُصرف لكم أجوركم وبدل رصيد إجازاتكم السنوية غير المستعملة خلال سبعة أيام من انتهاء العقد بحوالة بنكية، ونرجو تسليم كل ما بعهدتكم من ممتلكات الشركة في آخر يوم عمل.
نشكركم على جهودكم خلال مدة عملكم ونتمنى لكم التوفيق.
sign: ${FOR_CO} | ${RECEIPT}`,
  },

  clearance: {
    kind: 'clearance', name: 'Final clearance', title: 'مخالصة نهائية', prefix: 'X',
    fields: [F.doc_no, { ...F.date, label: 'Date signed' }, F.employee_no, F.name, F.id_number, F.hire_date, F.service_end,
      { key: 'exit_reason', label: 'Why it ended', type: 'select', options: EXIT_REASONS },
      { key: 'salary_due', label: 'Salary due (JOD)', type: 'number' }, { key: 'leave_pay', label: 'Unused leave (JOD)', type: 'number' },
      { key: 'commissions', label: 'Commission and incentives (JOD)', type: 'number' },
      { key: 'other_label', label: 'Other dues (what)' }, { key: 'other_amount', label: 'Other dues (JOD)', type: 'number' },
      { key: 'total', label: 'Total (JOD)', auto: true },
      { key: 'transfer_no', label: 'Bank transfer number' }, { key: 'transfer_date', label: 'Bank transfer date', type: 'date' },
      { key: 'hr_officer', label: 'HR officer receiving' }],
    body: `# مخالصة نهائية
| الرقم: {{doc_no}} | التاريخ: {{date}} |
أنا الموقع أدناه {{name}}، الرقم الوطني أو رقم جواز السفر {{id_number}}، الرقم الوظيفي {{employee_no}}، أقرّ بأن عملي لدى {{company}} بدأ بتاريخ {{hire_date}} وانتهى بتاريخ {{service_end}}، وأن سبب انتهائه: {{exit_reason}}.
وأقرّ بأنني استلمت بعد انتهاء عملي المبالغ الآتية:
| البند | المبلغ (دينار) |
| الرواتب المستحقة | {{salary_due}} |
| بدل الإجازات السنوية غير المستعملة | {{leave_pay}} |
| العمولات والحوافز | {{commissions}} |
| مستحقات أخرى: {{other_label}} | {{other_amount}} |
| المجموع | {{total}} |
وذلك بحوالة بنكية رقم {{transfer_no}} بتاريخ {{transfer_date}}.
وأقرّ بأن هذه المبالغ تمثل كامل مستحقاتي الناشئة عن عملي لدى الشركة وانتهائه، وبأنني أبرئ ذمتها منها إبراءً تاماً، وبأنني سلّمت كل ما كان بعهدتي من ممتلكاتها. وأتعهد بعدم إفشاء أي أسرار أو معلومات اطلعت عليها أثناء عملي.
sign: المقرّ بما فيه // الاسم: {{name}} // التوقيع: .................... // التاريخ: .................... | استلام الشركة للعهدة // الاسم: {{hr_officer}} // التوقيع: .................... // التاريخ: ....................`,
  },

  certificate: {
    kind: 'certificate', name: 'Certificate', title: 'شهادة', prefix: 'S',
    fields: [F.doc_no, F.date, { key: 'cert_type', label: 'Certificate type', type: 'select', options: CERT_TYPES },
      F.name, F.id_number, F.title, F.hire_date, F.service_end,
      { key: 'include_salary', label: 'Show the salary (proof of employment, on request)', type: 'select', options: YES_NO }, F.salary, F.signatory],
    body: `# شهادة
| الرقم: {{doc_no}} | التاريخ: {{date}} |
إلى من يهمه الأمر،
?[cert_type=إثبات عمل] تشهد {{company}} بأن السيد/ة {{name}}، الرقم الوطني أو رقم جواز السفر {{id_number}}، يعمل لديها بوظيفة {{title}} منذ {{hire_date}} وما زال على رأس عمله.
?[cert_type=إثبات عمل][include_salary=نعم] ويتقاضى راتباً شهرياً إجمالياً مقداره {{salary}} ديناراً أردنياً.
?[cert_type=شهادة خبرة] تشهد {{company}} بأن السيد/ة {{name}}، الرقم الوطني أو رقم جواز السفر {{id_number}}، عمل لديها بوظيفة {{title}} من {{hire_date}} حتى {{service_end}}.
أُعطيت هذه الشهادة بناءً على طلبه دون أدنى مسؤولية على الشركة.
sign: ${FOR_CO}`,
  },
}

export const DOC_KINDS = Object.keys(TEMPLATES) as DocKind[]

/** slots filled from COMPANY, not asked for */
const FIXED: Record<string, string> = { company: COMPANY.name }

/* ---------------------------------------------------------------- dates and numbers */
/** dd/mm/yyyy, as on the Ministry forms */
export const arDate = (s: string | null | undefined) => {
  if (!s) return ''
  const d = fromYmd(s.slice(0, 10))
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}
/** the same date a number of months on, clamped to the month's end */
export function addMonths(start: string, months: number) {
  const d = fromYmd(start), day = d.getDate()
  d.setDate(1); d.setMonth(d.getMonth() + months)
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return ymd(d)
}
/** the last day of a term of whole months: six months from 1 Jan ends 30 Jun */
export const termEnd = (start: string, months: number) => addDays(addMonths(start, months), -1)
const daysBetween = (a: string, b: string) => Math.round((fromYmd(b).getTime() - fromYmd(a).getTime()) / 864e5)

/** the next document number of a kind: W-2026-004 */
export function nextDocNo(kind: DocKind, issued: Pick<HrDoc, 'kind' | 'doc_no'>[], today: string) {
  const head = `${TEMPLATES[kind].prefix}-${today.slice(0, 4)}-`
  const n = Math.max(0, ...issued.filter(d => d.kind === kind && d.doc_no.startsWith(head)).map(d => Number(d.doc_no.slice(head.length)) || 0))
  return `${head}${String(n + 1).padStart(3, '0')}`
}
/** the next employee number: L-0001, L-0002… */
export function nextEmployeeNo(taken: (string | null)[]) {
  const n = Math.max(0, ...taken.map(t => /^L-(\d+)$/.exec(t ?? '')?.[1]).filter(Boolean).map(Number))
  return `L-${String(n + 1).padStart(4, '0')}`
}

/* ---------------------------------------------------------------- filling */
export interface PriorWarning { no: string; date: string }
export interface DocCtx {
  person: Person
  file?: HrFile | null
  /** basic monthly pay in JOD, if on file */
  salary?: number | null
  /** their shift, as printed: 16:00-01:00 */
  shift?: string
  /** the Arabic name from their application, if the file has none */
  nameFromApplication?: string
  today: string
  docNo: string
  /** whoever is issuing it, as printed */
  issuerName?: string
  issuerTitle?: string
  /** for a warning: the level it should be, and the warning it prints */
  level?: string
  warning?: { category?: string; reason?: string; violation_day?: string | null; hearing_day?: string | null; clause?: string; level?: string }
  /** for a termination: their printed warnings, newest first */
  priorWarnings?: PriorWarning[]
}

/** the earlier written warnings as one line, latest three, oldest first: W-2026-004 بتاريخ 02/10/2026 */
export const priorText = (ws: PriorWarning[]) =>
  ws.length ? ws.slice(0, 3).reverse().map(w => `${w.no || 'إنذار'} بتاريخ ${arDate(w.date)}`).join('، ') : 'لا يوجد'

/** the values a document opens with, from what is on file. Dates stay yyyy-mm-dd (they print
    as dd/mm/yyyy); anything not on file is left empty for HR to type. */
export function prefill(kind: DocKind, c: DocCtx): Record<string, string> {
  const p = c.person, f = c.file
  const start = f?.contract_start ?? p.start_date ?? ''
  const v: Record<string, string> = {
    doc_no: c.docNo, date: c.today,
    employee_no: f?.employee_no ?? '', name: f?.name_ar || c.nameFromApplication || '',
    title: f?.title_ar ?? '', department: f?.department ?? '',
    signatory: COMPANY.signatory, id_number: f?.id_number ?? '',
    contract_start: start,
    contract_end: f?.contract_end ?? (start ? termEnd(start, 6) : ''),
    probation_end: f?.probation_end ?? (start ? termEnd(start, 3) : ''),
    hire_date: p.start_date ?? start, service_end: p.end_date ?? '',
    salary: c.salary ? String(c.salary) : '',
  }
  const keys = new Set(TEMPLATES[kind].fields.map(x => x.key))
  if (kind === 'contract') Object.assign(v, {
    nationality: f?.nationality ?? '', address: f?.address ?? '', phone: p.phone ?? '', email: p.email ?? '',
    shift: c.shift ?? '', rest_day: f?.rest_day ?? '', dpo: COMPANY.dpo,
  })
  if (kind === 'failed_probation') v.last_day = c.today
  if (kind === 'warning') {
    const w = c.warning
    const level = w?.level || c.level || LEVELS[1]
    Object.assign(v, {
      level, violation: w?.category || '', violation_date: w?.violation_day ?? '', clause: w?.clause ?? '',
      details: w?.reason ?? '', hearing_date: w?.hearing_day ?? '', next_step: nextStepFor(level),
      issuer_name: c.issuerName ?? '', issuer_title: c.issuerTitle ?? '',
      prior: priorText(c.priorWarnings ?? []),
    })
  }
  if (kind === 'termination') {
    const [w1, w2] = (c.priorWarnings ?? []).slice(0, 2).reverse()   // the latest two, oldest first
    Object.assign(v, { service_end: p.end_date ?? c.today, ground: GROUNDS[0], facts: '',
      w1_no: w1?.no ?? '', w1_date: w1?.date ?? '', w2_no: w2?.no ?? '', w2_date: w2?.date ?? '' })
  }
  if (kind === 'non_renewal') v.date = c.today
  if (kind === 'clearance') Object.assign(v, {
    service_end: p.end_date ?? '', exit_reason: EXIT_REASONS[0], salary_due: '', leave_pay: '', commissions: '',
    other_label: '', other_amount: '', total: '', transfer_no: '', transfer_date: '', hr_officer: COMPANY.hrOfficer,
  })
  if (kind === 'certificate') Object.assign(v, { cert_type: p.status === 'left' ? CERT_TYPES[1] : CERT_TYPES[0], include_salary: 'لا' })
  return Object.fromEntries(Object.entries(derive(kind, v)).filter(([k]) => keys.has(k)))
}

/** what Quasar works out as HR types: the clearance's total */
export function derive(kind: DocKind, v: Record<string, string>): Record<string, string> {
  if (kind !== 'clearance') return v
  const amounts = ['salary_due', 'leave_pay', 'commissions', 'other_amount'].map(k => Number(v[k]) || 0)
  const sum = amounts.reduce((a, b) => a + b, 0)
  return { ...v, total: sum ? String(Math.round(sum * 1000) / 1000) : '' }
}

export const slotsOf = (body: string) => [...new Set([...body.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))]

/** the lines a document prints, with conditional lines kept or dropped */
function lines(kind: DocKind, values: Record<string, string>) {
  return TEMPLATES[kind].body.split('\n').flatMap(line => {
    const m = /^\?((?:\[[^\]=]+=[^\]]*\])+)\s*(.*)$/.exec(line)
    if (!m) return [line]
    const ok = [...m[1].matchAll(/\[([^\]=]+)=([^\]]*)\]/g)].every(([, k, want]) => (values[k] ?? '') === want)
    return ok ? [m[2]] : []
  })
}

/** the fields that will print but are still empty */
export function missing(kind: DocKind, values: Record<string, string>) {
  const used = new Set(slotsOf(lines(kind, values).join('\n')))
  return TEMPLATES[kind].fields.filter(f => used.has(f.key) && !(values[f.key] ?? '').trim())
}

/** a template's text with every slot filled; dates read dd/mm/yyyy, gaps show as dotted lines */
export function fill(kind: DocKind, values: Record<string, string>) {
  const dates = new Set(TEMPLATES[kind].fields.filter(f => f.type === 'date').map(f => f.key))
  return lines(kind, values).join('\n').replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    const raw = (FIXED[k] ?? values[k] ?? '').trim()
    if (!raw) return '................'
    return dates.has(k) ? arDate(raw) : raw
  })
}

export type Block =
  | { t: 'title'; text: string }
  | { t: 'h2'; text: string }
  | { t: 'row'; cells: string[] }
  | { t: 'sign'; cells: string[][] }
  | { t: 'small'; text: string }
  | { t: 'p'; text: string }
  | { t: 'gap' }

/** filled text as pages of blocks */
export function pages(text: string): Block[][] {
  return text.split(/\n---page\n/).map(page => page.split('\n').map((line): Block => {
    const s = line.trim()
    if (!s) return { t: 'gap' }
    if (s.startsWith('# ')) return { t: 'title', text: s.slice(2) }
    if (s.startsWith('## ')) return { t: 'h2', text: s.slice(3) }
    if (s.startsWith('> ')) return { t: 'small', text: s.slice(2) }
    if (s.startsWith('sign:')) return { t: 'sign', cells: s.slice(5).split('|').map(c => c.split('//').map(x => x.trim()).filter(Boolean)).filter(c => c.length) }
    if (s.startsWith('|')) return { t: 'row', cells: s.split('|').map(x => x.trim()).filter(Boolean) }
    return { t: 'p', text: s }
  }))
}

/* ---------------------------------------------------------------- the rules */
/** what HR should know before printing: the legal timing and what the law needs on file */
export function checks(kind: DocKind, v: Record<string, string>): string[] {
  const out: string[] = []
  const d = v.date
  if (kind === 'warning') {
    if (!v.hearing_date) out.push('A warning needs the date they were heard (Art. 48): hear them first.')
    else if (d && v.hearing_date > d) out.push('The hearing is dated after the warning. Hear them before it is issued.')
    if (v.violation_date && d) {
      if (v.violation_date > d) out.push('The violation is dated after the warning.')
      else if (daysBetween(v.violation_date, d) > 15) out.push(`Issued ${daysBetween(v.violation_date, d)} days after the violation. A warning must be issued within 15 days of it.`)
    }
    if ((v.details ?? '').length > 220) out.push('Keep what happened to two lines.')
  }
  if ((kind === 'contract' || kind === 'failed_probation') && v.contract_start && v.probation_end && v.probation_end > addMonths(v.contract_start, 3))
    out.push('Probation can be three months at most from the contract start.')
  if (kind === 'contract' && v.contract_start && v.contract_end && v.contract_end <= v.contract_start) out.push('The contract ends before it starts.')
  if (kind === 'failed_probation' && v.probation_end && d && d > v.probation_end)
    out.push(`Probation ended on ${arDate(v.probation_end)}. This letter must be issued and delivered on or before that day; after it, probation cannot be the reason.`)
  if (kind === 'termination' && v.ground === GROUNDS[0] && (!v.w1_no || !v.w1_date || !v.w2_no || !v.w2_date))
    out.push('Art. 28(d) needs two earlier written warnings on file: fill in both, or choose another ground.')
  if (kind === 'clearance') {
    if (v.service_end && d && d <= v.service_end) out.push('A clearance can only be signed after the last day of service.')
    if (v.transfer_date && d && d < v.transfer_date) out.push('Sign the clearance on or after the day they were paid.')
    if (!v.transfer_no) out.push('Pay them first: the clearance needs the bank transfer number.')
  }
  if (kind === 'certificate' && v.cert_type === CERT_TYPES[1] && !v.service_end) out.push('An experience certificate needs the day their service ended.')
  return out
}

/** contracts ending within the next 30 days (or already past their end and not yet dealt with) */
export function endingSoon(files: HrFile[], today: string, active: Set<string>) {
  const by = addDays(today, 30)
  return files.filter(f => f.contract_end && active.has(f.person_id) && f.contract_end <= by)
    .sort((a, b) => a.contract_end!.localeCompare(b.contract_end!))
}

