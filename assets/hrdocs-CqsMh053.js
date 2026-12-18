import{$n as e,Jn as t,Zt as n,gi as r,hi as i,or as a,pi as o,tr as s}from"./index-BmctJvlN.js";function c(){return i({queryKey:[`conduct`],queryFn:async()=>{let[e,t]=await Promise.all([o.from(`warnings`).select(`*`),o.from(`suspensions`).select(`*`)]);if(e.error)throw e.error;if(t.error)throw t.error;return{warnings:e.data,suspensions:t.data}}})}function l(){let e=r(),t=()=>Promise.all([`conduct`,`warnings`].map(t=>e.invalidateQueries({queryKey:[t]})).concat(e.invalidateQueries({queryKey:n}))),i=e=>{if(e)throw Error(e.message)};return{async warn(e){i((await o.from(`warnings`).insert(e)).error),await t()},async suspend(e){i((await o.from(`suspensions`).insert(e)).error),await t()},async removeWarning(e){i((await o.from(`warnings`).delete().eq(`id`,e)).error),await t()},async removeSuspension(e){i((await o.from(`suspensions`).delete().eq(`id`,e)).error),await t()}}}var u={name:`TUNGSTEN FOR SOFTWARE AND ARTIFICAL INTELLIGANCE LLC`,line:`عمّان، الأردن`,brand:`ESMNT`,web:`esmnt.com`,signatory:``,hrOfficer:``,dpo:``},d=[`الإخلال بمواعيد الدوام (الحضور والمغادرة)`,`الغياب عن العمل بدون عذر أو إذن`,`التواجد في غير الأماكن المخصصة للعمل`,`تعمد تخفيض الإنتاج أو جودته`,`النوم المتعمد أثناء أوقات الدوام`,`التشاجر في أماكن العمل`,`الادعاء الكاذب بالمرض`,`عدم التقيد بالزي أو بالمظهر اللائق`,`التلاعب في إثبات الحضور والانصراف`,`التعامل بطريقة غير لائقة مع العملاء`,`استعمال أدوات وأجهزة العمل لأغراض شخصية`,`إساءة استعمال المعدات أو الأدوات عن قصد أو إهمال`,`رفض تنفيذ تعليمات وأوامر العمل بما لا يخالف القوانين والأنظمة`,`مخالفة أخرى واردة في النظام الداخلي (تُذكر في الوصف)`],f=[`تنبيه خطي`,`الإنذار الأول`,`الإنذار الثاني`,`الإنذار الثالث والنهائي`],p=[`الإنذار الأول`,`الإنذار الثاني`,`الإنذار الثالث والنهائي`,`إنهاء الخدمة وفق المادة (28/د) من قانون العمل`],m=[`المادة (28/د): مخالفة النظام الداخلي للشركة بعد إنذاره خطياً مرتين`,`المادة (28/هـ): الغياب دون سبب مشروع أكثر من عشرة أيام متتالية أو أكثر من عشرين يوماً متقطعة خلال السنة`,`المادة (28/ب): عدم الوفاء بالالتزامات المترتبة عليه بموجب عقد العمل`,`المادة (28/ج): ارتكاب خطأ نشأ عنه خسارة مادية جسيمة للشركة`,`المادة (28/و): إفشاء الأسرار الخاصة بالعمل`,`المادة (28/أ): انتحال شخصية غيره أو تقديم شهادات أو وثائق مزورة`,`المادة (28/ز): صدور حكم قضائي قطعي بجناية أو بجنحة ماسة بالشرف والأخلاق العامة`,`المادة (28/ح): الوجود أثناء العمل في حالة سكر بيّن أو تحت تأثير مادة مخدرة`,`المادة (28/ط): الاعتداء أثناء العمل أو بسببه بالضرب أو التحقير`],h=[`استقالة الموظف`,`انتهاء مدة العقد`,`إنهاء الخدمة من الشركة`,`عدم اجتياز فترة التجربة`,`اتفاق الفريقين`],g=[`إثبات عمل`,`شهادة خبرة`],_=[`الجمعة`,`السبت`,`الأحد`,`الاثنين`,`الثلاثاء`,`الأربعاء`,`الخميس`],v=[`لا`,`نعم`],y=e=>f[Math.min(3,e+1)],b=e=>p[Math.max(0,f.indexOf(e))],x={doc_no:{key:`doc_no`,label:`Document number`,auto:!0},date:{key:`date`,label:`Date issued`,type:`date`},employee_no:{key:`employee_no`,label:`Employee number`},name:{key:`name`,label:`Name (Arabic, four parts)`},title:{key:`title`,label:`Job title (Arabic)`},department:{key:`department`,label:`Department (Arabic)`},signatory:{key:`signatory`,label:`Signing for the company`},id_number:{key:`id_number`,label:`National or passport number`},contract_start:{key:`contract_start`,label:`Contract start`,type:`date`},contract_end:{key:`contract_end`,label:`Contract end`,type:`date`},probation_end:{key:`probation_end`,label:`Probation ends`,type:`date`},hire_date:{key:`hire_date`,label:`Started work`,type:`date`},service_end:{key:`service_end`,label:`Service ends`,type:`date`},salary:{key:`salary`,label:`Monthly salary (JOD)`,type:`number`}},S=[x.doc_no,x.date,x.employee_no,x.name,x.title,x.department],C=`| اسم الموظف: {{name}} | الرقم الوظيفي: {{employee_no}} |
| المسمى الوظيفي: {{title}} | القسم: {{department}} |`,w=`عن الشركة // الاسم: {{signatory}} // التوقيع والختم: .................... // التاريخ: {{date}}`,T=`استلام الموظف // أقرّ باستلام نسخة من هذا الكتاب، وتوقيعي يعني الاستلام فقط. // التوقيع: .................... // التاريخ: ....................`,E=`> في حال رفض الموظف التوقيع: شاهد (1): ................ التوقيع: ............ شاهد (2): ................ التوقيع: ............`,D={contract:{kind:`contract`,name:`Fixed-term contract`,title:`عقد عمل محدد المدة`,prefix:`C`,flow:!0,fields:[...S,x.signatory,{key:`nationality`,label:`Nationality (Arabic)`},x.id_number,{key:`address`,label:`Address`},{key:`phone`,label:`Phone`},{key:`email`,label:`Email`},x.contract_start,x.contract_end,x.probation_end,x.salary,{key:`shift`,label:`Shift`},{key:`rest_day`,label:`Weekly day off`,type:`select`,options:_},{key:`dpo`,label:`Data protection contact (name and email)`}],body:`# عقد عمل محدد المدة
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
sign: ${w} | الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................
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
sign: ${w} | الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................
---page
# موافقة على معالجة البيانات الشخصية
أنا الموقع أدناه {{name}}، الرقم الوظيفي {{employee_no}}، أوافق صراحةً على ما يلي:
1. البيانات: أن تجمع الشركة بياناتي الشخصية وتعالجها، وهي: بيانات الهوية وصورة عنها، بيانات الاتصال والعنوان، رقم الحساب البنكي، بيانات الضمان الاجتماعي، سجلات الدوام والأداء، وتسجيلات مكالمات العمل والمراسلات على أنظمة الشركة.
2. الأغراض: إدارة التوظيف والعقود، صرف الرواتب، التسجيل في الضمان الاجتماعي، ضبط الجودة والتدريب، والوفاء بالتزامات الشركة القانونية.
3. المدة: طوال مدة عملي لدى الشركة، وبعد انتهائه للمدة التي يوجبها القانون، ثم تُتلف البيانات أو تُحجب هويتي فيها.
4. مكان الحفظ: أعلم أن بياناتي تُحفظ في نظام الشركة الإلكتروني المستضاف على خوادم خارج المملكة قد لا يتوافر فيها مستوى الحماية المقرر في المملكة، وأوافق على نقلها إليها.
5. الإفصاح: لا تُفصح الشركة عن بياناتي لعملائها أو لأي طرف آخر، إلا للجهات الرسمية والبنك في الحدود التي يقتضيها القانون وصرف الأجر.
6. حقوقي: لي حق الاطلاع على بياناتي والحصول على نسخة منها وتصحيحها وطلب محوها وسحب موافقتي، بطلب خطي إلى {{dpo}}، ولا يترتب على ممارستي أياً من هذه الحقوق أي جزاء.
sign: الموظف // الاسم: {{name}} // التوقيع: .................... // التاريخ: ....................`},failed_probation:{kind:`failed_probation`,name:`Failed probation`,title:`كتاب عدم اجتياز فترة التجربة`,prefix:`P`,fields:[...S,x.signatory,x.contract_start,x.probation_end,{key:`last_day`,label:`Last working day`,type:`date`}],body:`# كتاب عدم اجتياز فترة التجربة
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${C}
السيد/ة {{name}} المحترم/ة،
بالإشارة إلى عقد العمل الموقع معكم بتاريخ {{contract_start}}، وإلى المادة (3) منه والمادة (35) من قانون العمل، نبلغكم بأن الشركة قررت عدم استمراركم في العمل وإنهاء العقد خلال فترة التجربة التي تنتهي بتاريخ {{probation_end}}.
يكون آخر يوم عمل لكم هو {{last_day}}. تُصرف لكم أجوركم عن أيام عملكم حتى ذلك التاريخ خلال سبعة أيام بحوالة بنكية، ونرجو تسليم كل ما بعهدتكم من ممتلكات الشركة في آخر يوم عمل.
نشكركم على جهودكم ونتمنى لكم التوفيق.
sign: ${w} | ${T}
${E}`},warning:{kind:`warning`,name:`Written warning`,title:`إنذار خطي`,prefix:`W`,fields:[...S,{key:`level`,label:`Warning type`,type:`select`,options:f},{key:`violation`,label:`Violation`,type:`select`,options:d},{key:`violation_date`,label:`Date of the violation`,type:`date`},{key:`clause`,label:`Clause in the internal regulations`},{key:`details`,label:`What happened (two lines at most)`,type:`textarea`},{key:`hearing_date`,label:`Heard on`,type:`date`},{key:`next_step`,label:`If it happens again`,type:`select`,options:p},{key:`prior`,label:`Earlier warnings on file`},{key:`issuer_name`,label:`Issued by (name)`},{key:`issuer_title`,label:`Issued by (title)`}],body:`# إنذار خطي
| رقم الإنذار: {{doc_no}} | تاريخ الإصدار: {{date}} |
${C}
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
${E}`},termination:{kind:`termination`,name:`Termination`,title:`كتاب إنهاء خدمات`,prefix:`T`,fields:[...S,x.signatory,x.service_end,{key:`ground`,label:`Ground (Labour Law Art. 28)`,type:`select`,options:m},{key:`facts`,label:`The facts and their date`,type:`textarea`},{key:`w1_no`,label:`First warning number`},{key:`w1_date`,label:`First warning date`,type:`date`},{key:`w2_no`,label:`Second warning number`},{key:`w2_date`,label:`Second warning date`,type:`date`}],body:`# كتاب إنهاء خدمات
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${C}
السيد/ة {{name}} المحترم/ة،
نبلغكم بأن الشركة قررت إنهاء خدماتكم لديها اعتباراً من {{service_end}}، استناداً إلى:
{{ground}}
الوقائع: {{facts}}
?[ground=${m[0]}] الإنذارات السابقة: الإنذار رقم {{w1_no}} بتاريخ {{w1_date}}، والإنذار رقم {{w2_no}} بتاريخ {{w2_date}}.
تُصرف لكم أجوركم حتى تاريخ انتهاء الخدمة وبدل رصيد إجازاتكم السنوية غير المستعملة خلال سبعة أيام بحوالة بنكية. نرجو تسليم كل ما بعهدتكم من ممتلكات الشركة، ويبقى التزامكم بالسرية قائماً بعد انتهاء الخدمة.
sign: ${w} | ${T}
${E}`},non_renewal:{kind:`non_renewal`,name:`Non-renewal`,title:`كتاب عدم تجديد العقد`,prefix:`N`,fields:[...S,x.signatory,x.contract_start,x.contract_end],body:`# كتاب عدم تجديد العقد
| الرقم: {{doc_no}} | التاريخ: {{date}} |
${C}
السيد/ة {{name}} المحترم/ة،
بالإشارة إلى عقد العمل محدد المدة الموقع معكم بتاريخ {{contract_start}}، نبلغكم بأن العقد ينتهي بانتهاء مدته بتاريخ {{contract_end}} وأن الشركة لن تجدده، ويكون ذلك التاريخ آخر يوم عمل لكم.
تُصرف لكم أجوركم وبدل رصيد إجازاتكم السنوية غير المستعملة خلال سبعة أيام من انتهاء العقد بحوالة بنكية، ونرجو تسليم كل ما بعهدتكم من ممتلكات الشركة في آخر يوم عمل.
نشكركم على جهودكم خلال مدة عملكم ونتمنى لكم التوفيق.
sign: ${w} | ${T}`},clearance:{kind:`clearance`,name:`Final clearance`,title:`مخالصة نهائية`,prefix:`X`,fields:[x.doc_no,{...x.date,label:`Date signed`},x.employee_no,x.name,x.id_number,x.hire_date,x.service_end,{key:`exit_reason`,label:`Why it ended`,type:`select`,options:h},{key:`salary_due`,label:`Salary due (JOD)`,type:`number`},{key:`leave_pay`,label:`Unused leave (JOD)`,type:`number`},{key:`commissions`,label:`Commission and incentives (JOD)`,type:`number`},{key:`other_label`,label:`Other dues (what)`},{key:`other_amount`,label:`Other dues (JOD)`,type:`number`},{key:`total`,label:`Total (JOD)`,auto:!0},{key:`transfer_no`,label:`Bank transfer number`},{key:`transfer_date`,label:`Bank transfer date`,type:`date`},{key:`hr_officer`,label:`HR officer receiving`}],body:`# مخالصة نهائية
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
sign: المقرّ بما فيه // الاسم: {{name}} // التوقيع: .................... // التاريخ: .................... | استلام الشركة للعهدة // الاسم: {{hr_officer}} // التوقيع: .................... // التاريخ: ....................`},certificate:{kind:`certificate`,name:`Certificate`,title:`شهادة`,prefix:`S`,fields:[x.doc_no,x.date,{key:`cert_type`,label:`Certificate type`,type:`select`,options:g},x.name,x.id_number,x.title,x.hire_date,x.service_end,{key:`include_salary`,label:`Show the salary (proof of employment, on request)`,type:`select`,options:v},x.salary,x.signatory],body:`# شهادة
| الرقم: {{doc_no}} | التاريخ: {{date}} |
إلى من يهمه الأمر،
?[cert_type=إثبات عمل] تشهد {{company}} بأن السيد/ة {{name}}، الرقم الوطني أو رقم جواز السفر {{id_number}}، يعمل لديها بوظيفة {{title}} منذ {{hire_date}} وما زال على رأس عمله.
?[cert_type=إثبات عمل][include_salary=نعم] ويتقاضى راتباً شهرياً إجمالياً مقداره {{salary}} ديناراً أردنياً.
?[cert_type=شهادة خبرة] تشهد {{company}} بأن السيد/ة {{name}}، الرقم الوطني أو رقم جواز السفر {{id_number}}، عمل لديها بوظيفة {{title}} من {{hire_date}} حتى {{service_end}}.
أُعطيت هذه الشهادة بناءً على طلبه دون أدنى مسؤولية على الشركة.
sign: ${w}`}},O=Object.keys(D),k={company:u.name},A=t=>{if(!t)return``;let n=e(t.slice(0,10));return`${s(n.getDate())}/${s(n.getMonth()+1)}/${n.getFullYear()}`};function j(t,n){let r=e(t),i=r.getDate();return r.setDate(1),r.setMonth(r.getMonth()+n),r.setDate(Math.min(i,new Date(r.getFullYear(),r.getMonth()+1,0).getDate())),a(r)}var M=(e,n)=>t(j(e,n),-1),N=(t,n)=>Math.round((e(n).getTime()-e(t).getTime())/864e5);function P(e,t,n){let r=`${D[e].prefix}-${n.slice(0,4)}-`,i=Math.max(0,...t.filter(t=>t.kind===e&&t.doc_no.startsWith(r)).map(e=>Number(e.doc_no.slice(r.length))||0));return`${r}${String(i+1).padStart(3,`0`)}`}function F(e){let t=Math.max(0,...e.map(e=>/^L-(\d+)$/.exec(e??``)?.[1]).filter(Boolean).map(Number));return`L-${String(t+1).padStart(4,`0`)}`}var I=e=>e.length?e.slice(0,3).reverse().map(e=>`${e.no||`إنذار`} بتاريخ ${A(e.date)}`).join(`، `):`لا يوجد`;function L(e,t){let n=t.person,r=t.file,i=r?.contract_start??n.start_date??``,a={doc_no:t.docNo,date:t.today,employee_no:r?.employee_no??``,name:r?.name_ar||t.nameFromApplication||``,title:r?.title_ar??``,department:r?.department??``,signatory:u.signatory,id_number:r?.id_number??``,contract_start:i,contract_end:r?.contract_end??(i?M(i,6):``),probation_end:r?.probation_end??(i?M(i,3):``),hire_date:n.start_date??i,service_end:n.end_date??``,salary:t.salary?String(t.salary):``},o=new Set(D[e].fields.map(e=>e.key));if(e===`contract`&&Object.assign(a,{nationality:r?.nationality??``,address:r?.address??``,phone:n.phone??``,email:n.email??``,shift:t.shift??``,rest_day:r?.rest_day??``,dpo:u.dpo}),e===`failed_probation`&&(a.last_day=t.today),e===`warning`){let e=t.warning,n=e?.level||t.level||f[1];Object.assign(a,{level:n,violation:e?.category||``,violation_date:e?.violation_day??``,clause:e?.clause??``,details:e?.reason??``,hearing_date:e?.hearing_day??``,next_step:b(n),issuer_name:t.issuerName??``,issuer_title:t.issuerTitle??``,prior:I(t.priorWarnings??[])})}if(e===`termination`){let[e,r]=(t.priorWarnings??[]).slice(0,2).reverse();Object.assign(a,{service_end:n.end_date??t.today,ground:m[0],facts:``,w1_no:e?.no??``,w1_date:e?.date??``,w2_no:r?.no??``,w2_date:r?.date??``})}return e===`non_renewal`&&(a.date=t.today),e===`clearance`&&Object.assign(a,{service_end:n.end_date??``,exit_reason:h[0],salary_due:``,leave_pay:``,commissions:``,other_label:``,other_amount:``,total:``,transfer_no:``,transfer_date:``,hr_officer:u.hrOfficer}),e===`certificate`&&Object.assign(a,{cert_type:n.status===`left`?g[1]:g[0],include_salary:`لا`}),Object.fromEntries(Object.entries(R(e,a)).filter(([e])=>o.has(e)))}function R(e,t){if(e!==`clearance`)return t;let n=[`salary_due`,`leave_pay`,`commissions`,`other_amount`].map(e=>Number(t[e])||0).reduce((e,t)=>e+t,0);return{...t,total:n?String(Math.round(n*1e3)/1e3):``}}var z=e=>[...new Set([...e.matchAll(/\{\{(\w+)\}\}/g)].map(e=>e[1]))];function B(e,t){return D[e].body.split(`
`).flatMap(e=>{let n=/^\?((?:\[[^\]=]+=[^\]]*\])+)\s*(.*)$/.exec(e);return n?[...n[1].matchAll(/\[([^\]=]+)=([^\]]*)\]/g)].every(([,e,n])=>(t[e]??``)===n)?[n[2]]:[]:[e]})}function V(e,t){let n=new Set(z(B(e,t).join(`
`)));return D[e].fields.filter(e=>n.has(e.key)&&!(t[e.key]??``).trim())}function H(e,t){let n=new Set(D[e].fields.filter(e=>e.type===`date`).map(e=>e.key));return B(e,t).join(`
`).replace(/\{\{(\w+)\}\}/g,(e,r)=>{let i=(k[r]??t[r]??``).trim();return i?n.has(r)?A(i):i:`................`})}function U(e){return e.split(/\n---page\n/).map(e=>e.split(`
`).map(e=>{let t=e.trim();return t?t.startsWith(`# `)?{t:`title`,text:t.slice(2)}:t.startsWith(`## `)?{t:`h2`,text:t.slice(3)}:t.startsWith(`> `)?{t:`small`,text:t.slice(2)}:t.startsWith(`sign:`)?{t:`sign`,cells:t.slice(5).split(`|`).map(e=>e.split(`//`).map(e=>e.trim()).filter(Boolean)).filter(e=>e.length)}:t.startsWith(`|`)?{t:`row`,cells:t.split(`|`).map(e=>e.trim()).filter(Boolean)}:{t:`p`,text:t}:{t:`gap`}}))}function W(e,t){let n=[],r=t.date;return e===`warning`&&(t.hearing_date?r&&t.hearing_date>r&&n.push(`The hearing is dated after the warning. Hear them before it is issued.`):n.push(`A warning needs the date they were heard (Art. 48): hear them first.`),t.violation_date&&r&&(t.violation_date>r?n.push(`The violation is dated after the warning.`):N(t.violation_date,r)>15&&n.push(`Issued ${N(t.violation_date,r)} days after the violation. A warning must be issued within 15 days of it.`)),(t.details??``).length>220&&n.push(`Keep what happened to two lines.`)),(e===`contract`||e===`failed_probation`)&&t.contract_start&&t.probation_end&&t.probation_end>j(t.contract_start,3)&&n.push(`Probation can be three months at most from the contract start.`),e===`contract`&&t.contract_start&&t.contract_end&&t.contract_end<=t.contract_start&&n.push(`The contract ends before it starts.`),e===`failed_probation`&&t.probation_end&&r&&r>t.probation_end&&n.push(`Probation ended on ${A(t.probation_end)}. This letter must be issued and delivered on or before that day; after it, probation cannot be the reason.`),e!==`termination`||t.ground!==m[0]||t.w1_no&&t.w1_date&&t.w2_no&&t.w2_date||n.push(`Art. 28(d) needs two earlier written warnings on file: fill in both, or choose another ground.`),e===`clearance`&&(t.service_end&&r&&r<=t.service_end&&n.push(`A clearance can only be signed after the last day of service.`),t.transfer_date&&r&&r<t.transfer_date&&n.push(`Sign the clearance on or after the day they were paid.`),t.transfer_no||n.push(`Pay them first: the clearance needs the bank transfer number.`)),e===`certificate`&&t.cert_type===g[1]&&!t.service_end&&n.push(`An experience certificate needs the day their service ended.`),n}function G(e,n,r){let i=t(n,30);return e.filter(e=>e.contract_end&&r.has(e.person_id)&&e.contract_end<=i).sort((e,t)=>e.contract_end.localeCompare(t.contract_end))}export{L as _,D as a,l as b,W as c,H as d,y as f,U as g,F as h,_ as i,R as l,P as m,O as n,d as o,V as p,f as r,A as s,u as t,G as u,M as v,c as y};