/* mapCreator — Arabic / English interface.
   The UI is written in Arabic; in English mode every Arabic phrase that appears in the
   page (static markup, toasts, lists, dialogs, tooltips) is translated on the fly from
   this dictionary.  User content (feature names, descriptions, fields, search results)
   is left untouched. */
(function () {
  'use strict';
  const MC = (window.MC = window.MC || {});
  let state = {};
  try { state = JSON.parse(localStorage.getItem('earthlens.v1') || '{}'); } catch (e) {}
  MC.lang = state.lang === 'en' ? 'en' : 'ar';

  const EN = {
    // brand / chrome
    'منصة الباحث الجغرافي': 'Geographic research platform', 'منصة الباحث في المعالم والخرائط': 'Landmark & map research platform',
    'المعالم والبيانات': 'Features & data', 'استخراج الصور': 'Image extraction', 'المساعدة والاختصارات': 'Help & shortcuts',
    'الوضع الفاتح / الداكن': 'Light / dark mode', 'مصدر الخريطة': 'Base map', 'الأسماء': 'Labels', 'أسماء الأماكن': 'Place names',
    'إظهار/إخفاء الأسماء على الخريطة': 'Show/hide labels on the map', 'بحث': 'Search', 'ابحث عن مكان، أو أدخل إحداثيات مثل': 'Search a place, or enter coordinates like',
    'جارٍ البحث': 'Searching', 'لا نتائج': 'No results', 'تعذّر البحث': 'Search failed', 'إضافة كمعلم في المشروع': 'Add as a landmark to the project',
    'صيغة الإحداثيات': 'Coordinate format', 'عشري / درجات-دقائق-ثواني': 'Decimal / DMS', 'عشري': 'Decimal', 'انقر للنسخ': 'Click to copy',
    'التكبير': 'Zoom', 'تقريب': 'Zoom in', 'تصغير': 'Zoom out', 'إغلاق': 'Close', 'إلغاء': 'Cancel', 'موافق': 'OK', 'حفظ': 'Save', 'حذف': 'Delete',
    'تطبيق': 'Apply', 'تحميل': 'Download', 'تنزيل': 'Download', 'نسخ': 'Copy', 'تصدير': 'Export', 'استيراد': 'Import', 'إضافة': 'Add', 'تحديث': 'Refresh',
    'إعادة': 'Redo', 'تراجع': 'Undo', 'مسح': 'Clear', 'الكل': 'All', 'بدون': 'None', 'افتراضي': 'Default', 'مخصص': 'Custom', 'تنبيه': 'Warning',
    'أو': 'or', 'و': 'and', 'من': 'of', 'في': 'in', 'إلى': 'to', 'فقط': 'only', 'مثال': 'Example', 'يكفي': 'enough', 'أعد': 'Redo',
    'اضغط': 'Press', 'اضغط واسحب': 'Press and drag', 'انقر': 'Click', 'استخدم': 'Use', 'أفلت الملف هنا': 'Drop the file here',
    'أو اسحبه إلى النافذة': 'or drag it onto the window', 'أو اسحب ملف': 'or drag a file', 'إلى النافذة': 'onto the window',
    // units
    'م': 'm', 'كم': 'km', 'سم': 'cm', 'هكتار': 'ha', 'بكسل': 'px', 'ميغابكسل': 'MP', 'غيغابكسل': 'GP', 'ث': 's', 'د': 'min', 'س': 'h',
    'م فوق سطح البحر': 'm above sea level', 'بالمتر المربع': 'Square metres', 'بالهكتار': 'Hectares',
    // basemaps
    'صور فضائية وجوية': 'Satellite & aerial imagery', 'خرائط الشوارع': 'Street maps', 'التضاريس والطبيعة': 'Terrain & nature', 'خرائط فاتحة وداكنة': 'Light & dark canvases',
    'مزوّدات مضافة': 'Added providers', 'صور الأقمار الصناعية': 'Satellite imagery', 'صور أوضح أحياناً': 'sometimes clearer', 'صور جوية (أمريكا فقط': 'Aerial imagery (USA only',
    'شوارع': 'Streets', 'ناشيونال جيوغرافيك': 'National Geographic', 'إنساني': 'Humanitarian', 'طرق ومسارات': 'Roads & trails', 'طبوغرافية': 'Topographic',
    'خطوط كنتور': 'Contours', 'تظليل التضاريس': 'Shaded relief', 'التضاريس': 'Terrain', 'جغرافية طبيعية': 'Physical', 'المحيطات والأعماق': 'Oceans & bathymetry',
    'فاتحة': 'Light', 'داكنة': 'Dark', 'رمادية فاتحة': 'Light gray', 'رمادية داكنة': 'Dark gray', 'مزوّد مخصص': 'Custom provider', 'مزوّدات': 'Providers',
    'إضافة مزوّد خرائط': 'Add a map provider', 'إضافة مزوّد (رابط': 'Add provider (URL', 'رابط بلاطات': 'Tile URL', 'الصق أي واحد من': 'Paste any one of',
    'المنسوخ من صفحة': 'copied from the page', 'رابط البلاطات يجب أن يحتوي على': 'The tile URL must contain', 'أُضيف المزوّد': 'Provider added',
    'تعذّر إضافة المزوّد': 'Could not add the provider', 'اسم (اختياري': 'Name (optional', 'كود': 'code', 'أو كود': 'or code',
    // projects & features
    'مشروع': 'Project', 'مشاريع': 'Projects', 'مشروع جديد': 'New project', 'مشروعي الأول': 'My first project', 'اسم المشروع': 'Project name',
    'اسم المشروع الجديد': 'New project name', 'إعادة تسمية': 'Rename', 'حذف المشروع': 'Delete project', 'حُذف المشروع': 'Project deleted', 'أُنشئ المشروع': 'Project created',
    'المشروع الحالي': 'Current project', 'المشروع فارغ': 'The project is empty', 'استُورد المشروع': 'Project imported', 'ملف المشروع': 'Project file',
    'نسخة احتياطية كاملة مع الصور': 'Full backup including photos', 'آخر تعديل': 'last modified', 'أُنشئ': 'Created', 'نسخة': 'copy',
    'معلم': 'Landmark', 'معالم': 'Landmarks', 'المعالم': 'Landmarks', 'مسار': 'Path', 'مسارات': 'Paths', 'المسارات': 'Paths', 'مساحة': 'Area', 'مساحات': 'Areas', 'المساحات': 'Areas',
    'معالم ومسارات ومساحات': 'landmarks, paths and areas', 'عنصر': 'item(s)', 'النوع': 'Type', 'التصنيف': 'Category', 'التصنيفات': 'Categories', 'تصنيف': 'Category',
    'تصنيف جديد': 'New category', 'تصنيفات المشروع': 'Project categories', 'حُفظت التصنيفات': 'Categories saved', 'يجب إبقاء تصنيف واحد على الأقل': 'Keep at least one category',
    'الرمز (إيموجي) واسم التصنيف ولونه': 'Icon (emoji), category name and colour', 'العناصر في تصنيف محذوف تنتقل إلى آخر تصنيف': 'Items in a deleted category move to the last one',
    'موقع أثري': 'Archaeological site', 'معلم ديني': 'Religious site', 'مبنى تاريخي': 'Historic building', 'نقش / فن صخري': 'Inscription / rock art',
    'بئر / مصدر ماء': 'Well / water source', 'معلم طبيعي': 'Natural feature', 'جبل / تضاريس': 'Mountain / landform', 'طريق / درب': 'Road / trail', 'منطقة دراسة': 'Study area', 'أخرى': 'Other',
    'بحث في الأسماء والأوصاف والحقول': 'Search names, descriptions and fields', 'لا نتائج مطابقة': 'No matching results', 'انقر للتصفية': 'Click to filter',
    'انقر مرتين للإخفاء/الإظهار على الخريطة': 'Double-click to hide/show on the map', 'عرض كل العناصر': 'Show all items', 'صدّر إلى': 'Export to',
    'المصفّى فقط': 'filtered only', 'نتائج البحث الحالية': 'current search results', 'جدول بالإحداثيات': 'Table with coordinates', 'لبرامج': 'for', 'والمبرمجين': 'and developers',
    'تُفتح في': 'opens in', 'يُفتح في': 'opens in', 'أجهزة': 'devices', 'والتطبيقات الميدانية': 'and field apps', 'صُدّر': 'Exported', 'استُورد': 'Imported', 'اكتمل الاستيراد': 'Import complete',
    'تعذّر استيراد': 'Could not import', 'لم يُعثر على عناصر في الملف': 'No features found in the file', 'صيغة غير معروفة': 'Unknown format', 'لم أجد أعمدة': 'Could not find columns',
    'لم يُتعرّف على محتوى الملف (فلتر / مزوّد': 'File content not recognised (filter / provider', 'خط الطول': 'Longitude', 'خط العرض': 'Latitude',
    'ابدأ مشروعك البحثي': 'Start your research project', 'استخدم الأدوات أعلى يسار الخريطة لإضافة': 'Use the tools at the top-left of the map to add a',
    'أو رسم': 'draw a', 'أو تحديد': 'or mark an', '، أو استورد ملف': ', or import a', 'انقر أي عنصر لفتح بطاقته': 'Click any item to open its card',
    // folders & templates
    'مجلد': 'Folder', 'المجلد': 'Folder', 'مجلد جديد': 'New folder', 'مجلد (طبقة) لتجميع العناصر': 'A folder (layer) to group items', 'بدون مجلد': 'No folder',
    'اسم المجلد': 'Folder name', 'اسم المجلد الجديد': 'New folder name', 'اسم المجلد الجديد (مثل': 'New folder name (e.g.', 'أُنشئ المجلد': 'Folder created',
    'نقل النتائج إلى مجلد': 'Move results to folder', 'انقل كل النتائج الظاهرة (بعد البحث أو التصفية) إلى مجلد': 'Move all visible results (after search or filtering) to a folder',
    'نقل': 'Move', 'نُقل': 'Moved', 'عنصر (نتائج البحث/التصفية الحالية) إلى': 'item(s) (current search/filter results) to', 'لا توجد عناصر لنقلها': 'No items to move',
    'اسحب العناصر إلى هنا': 'Drag items here', 'فتح / إغلاق': 'Open / close', 'إظهار / إخفاء على الخريطة': 'Show / hide on the map', 'عرض المجلد على الخريطة': 'Zoom to folder',
    'حذف المجلد': 'Delete folder', 'اجعله المجلد النشط': 'Make it the active folder', 'العناصر الجديدة تُضاف إليه': 'new items are added to it',
    'العناصر الجديدة ستُضاف إلى': 'New items will be added to', 'أُلغي المجلد النشط': 'Active folder cleared', 'المجلد يحتوي': 'The folder contains',
    'حذف المجلد مع عناصره': 'delete the folder and its items', 'حذف المجلد فقط ونقل عناصره خارجه': 'delete the folder only and keep its items',
    'حُذف المجلد وعناصره': 'Folder and items deleted', 'حُذف المجلد ونُقلت عناصره': 'Folder deleted, items kept', 'الطبقة': 'Layer',
    'قوالب الرفع': 'Upload templates', 'قالب': 'Template', 'ملف جاهز تعبّئه في': 'A ready file to fill in', 'ثم ترفعه': 'then upload',
    'معالم ومسارات ومساحات': 'landmarks, paths and areas', 'عبّئ القالب ثم ارفعه عبر': 'Fill in the template, then upload it via',
    // drawing tools
    'تحديد وتعديل': 'Select & edit', 'إضافة معلم': 'Add landmark', 'رسم مسار': 'Draw path', 'تحديد مساحة': 'Draw area', 'قياس مسافة سريع': 'Quick distance measure', 'قياس': 'Measure',
    'إظهار/إخفاء الأسماء': 'Show/hide labels', 'انقر على الخريطة لوضع المعلم': 'Click the map to place the landmark', 'انقر لوضع المعلم': 'Click to place the landmark',
    'انقر لإضافة نقاط المسار': 'Click to add path points', 'انقر مرتين للإنهاء': 'double-click to finish', 'انقر لرسم حدود المساحة': 'Click to draw the area boundary',
    'انقر على النقطة الأولى للإغلاق': 'click the first point to close', 'انقر على النقطة الأولى لإغلاق المساحة': 'Click the first point to close the area',
    'انقر لقياس المسافة': 'Click to measure distance', 'انقر على آخر نقطة أو انقر مرتين للإنهاء': 'Click the last point or double-click to finish',
    'انقر لإضافة نقطة': 'Click to add a point', 'انقر على الخريطة لوضع النقطة': 'Click the map to place the point', 'لا يوجد ما يُتراجع عنه': 'Nothing to undo', 'لا يوجد ما يُعاد': 'Nothing to redo',
    'للتراجع': 'to undo', 'للتراجع،': 'to undo,', 'للإلغاء': 'to cancel', 'المسافة': 'Distance',
    // editor
    'اسم العنصر': 'Item name', 'الاسم': 'Name', 'الوصف': 'Description', 'الوصف والملاحظات البحثية': 'Description & research notes', 'اللون': 'Colour', 'خط متقطع': 'Dashed line',
    'الحقول': 'Fields', 'إضافة حقل': 'Add field', 'اسم الحقل': 'Field name', 'القيمة': 'Value', 'حقل مخصص': 'Custom field', 'أضف حقولاً مثل الحقبة والحالة والمصدر': 'Add fields such as era, condition and source',
    'الحقبة': 'Era', 'الحقبة / العصر': 'Era / period', 'الحالة': 'Condition', 'المصدر': 'Source', 'المصدر / المرجع': 'Source / reference', 'المادة': 'Material', 'رقم التسجيل': 'Registration no.',
    'تاريخ الزيارة': 'Visit date', 'الباحث': 'Researcher', 'الصور': 'Photos', 'صور': 'Photos', 'صورة': 'Image', 'لا توجد صور ميدانية': 'No field photos', 'تعذّرت إضافة الصورة': 'Could not add the photo',
    'القياسات': 'Measurements', 'الطول': 'Length', 'المساحة': 'Area', 'المحيط': 'Perimeter', 'المركز': 'Centre', 'النقطة': 'Point', 'نقطة': 'point', 'نقاط': 'points',
    'عدد النقاط': 'Points', 'عدد الرؤوس': 'Vertices', 'الاتجاه': 'Bearing', 'الاتجاه العام': 'Overall bearing', 'المسافة المستقيمة': 'Straight-line distance', 'معامل التعرّج': 'Sinuosity',
    'الارتفاع': 'Elevation', 'الارتفاع (م': 'Elevation (m', 'الارتفاع عن سطح البحر': 'Elevation above sea level', 'الارتفاع هنا': 'Elevation here', 'جلب الارتفاع': 'Get elevation',
    'جارٍ جلب الارتفاعات': 'Fetching elevations', 'تعذّر جلب الارتفاع': 'Could not get elevation', 'تعذّر جلب الارتفاعات': 'Could not get elevations', 'مقطع الارتفاع': 'Elevation profile',
    'رسم المقطع': 'Draw profile', 'صعود تراكمي': 'Total ascent', 'نزول تراكمي': 'Total descent', 'متوسط الميل': 'Average slope', 'أدنى / أعلى': 'Min / max',
    'نسخ العنصر': 'Duplicate item', 'رجوع للقائمة': 'Back to list', 'استخراج صورة فضائية لهذا العنصر': 'Extract a satellite image of this item',
    'ينقلك لأداة الاستخراج مع تحديد جاهز': 'Takes you to the extraction tool with the area ready', 'بدون اسم': 'Untitled', 'حُفظ': 'Saved', 'تم الحفظ': 'Saved',
    // context menu
    'إضافة معلم هنا': 'Add landmark here', 'نسخ الإحداثيات': 'Copy coordinates', 'نُسخت الإحداثيات': 'Coordinates copied', 'استخراج صورة لهذا الموقع': 'Extract an image of this spot',
    'نُسخ': 'Copied', 'تعذّر النسخ': 'Copy failed', 'النسخ غير مدعوم': 'Copying is not supported',
    // extraction: selection
    'حدّد المنطقة': 'Select the area', 'شكل حر': 'Free shape', 'مستطيل': 'Rectangle', 'مربع': 'Square', 'المربع': 'Square', 'نقاط حرة': 'Free points', 'نقاط بحرية': 'free points',
    'من العرض': 'From view', 'من العرض الحالي': 'from the current view', 'تقريب للتحديد': 'Zoom to selection', 'لا يوجد تحديد': 'No selection', 'لا يوجد تحديد بعد': 'No selection yet',
    'تم التحديد': 'Selected', 'تم التحديد من العرض الحالي': 'Selected from the current view', 'استُعيد آخر تحديد': 'Last selection restored', 'استُورد التحديد من': 'Selection imported from',
    'تراجع نقطة': 'Undo point', 'انقر لوضع النقطة الأولى': 'Click to place the first point', 'آخر نقطة': 'last point', 'اسحب الزوايا للتعديل': 'Drag the corners to adjust',
    'اسحب الزوايا للتعديل، أو المركز للتحريك، أو المقبض العلوي للتدوير': 'Drag corners to adjust, the centre to move, or the top handle to rotate',
    'اسحب الزوايا المرقّمة، أو المقبض الأوسط للتحريك، أو المقبض العلوي للتدوير': 'Drag the numbered corners, the middle handle to move, or the top handle to rotate',
    'اسحب لتحريك التحديد': 'Drag to move the selection', 'اسحب لتدوير التحديد': 'Drag to rotate the selection', 'اسحب لتعديل الزاوية': 'Drag to adjust the corner',
    'اختر أداة': 'Pick a tool', 'اختر أداة ثم حدّد المنطقة على الخريطة': 'Pick a tool, then select the area on the map', 'حدّد منطقة أولاً': 'Select an area first',
    'اضغط واسحب على الخريطة لرسم': 'Press and drag on the map to draw a', 'ثم انقر على الخريطة لنقلها': 'then click the map to move it', 'عدّل التحديد': 'Adjust the selection',
    'تعتيم الباقي': 'Dim the rest', 'للتحديد من العرض الحالي': 'to select from the current view', 'للمسح': 'to clear', 'يمكنك اختيار أي': 'You can pick any',
    // extraction: resolution
    'دقة الاستخراج': 'Export resolution', 'الدقة': 'Resolution', 'الدقة الأرضية': 'Ground resolution', 'أبعاد الصورة': 'Image size', 'الأبعاد': 'Dimensions', 'البلاطات': 'Tiles',
    'الحجم التقريبي': 'Approx. size', 'حجم الملف التقريبي': 'Approx. file size', 'الحجم': 'Size', 'أصلي': 'native', 'مكبّر رقمياً': 'digitally upscaled', 'تكبير رقمي': 'Digital zoom',
    'سيُكبَّر رقمياً': 'will be upscaled digitally', 'أعلى من الدقة الأصلية': 'above native resolution', 'أقصى دقة أصلية للمصدر': 'Max native zoom of the source',
    'اختر الدقة من سلّم': 'Pick the resolution from the ladder', 'اختر الدقة ثم اضغط': 'Pick the resolution then press', 'اختر دقة أقل': 'Pick a lower resolution', 'اختر تكبيراً أقل': 'Pick a lower zoom',
    'الصورة أكبر من حدود المتصفح': 'The image exceeds browser limits', 'يتجاوز الحد': 'exceeds the limit', 'قلّل مستوى التكبير أو المساحة': 'Reduce the zoom level or the area',
    'وضع كبير': 'Large mode', 'تقسيم تلقائي بلا حدود': 'Automatic tiling, no limit', 'بلا حد للمتصفح': 'no browser limit', 'ستُقسَّم تلقائياً إلى كتل وتُكتب على القرص مباشرة': 'Will be split into blocks automatically and written straight to disk',
    'يحتاج كصورة واحدة بالذاكرة': 'needs as one in-memory image', 'يحتاج بالتقسيم': 'needs when tiled', 'أكبر من': 'larger than', 'الحد': 'Limit',
    // filters
    'الفلاتر': 'Filters', 'الفلتر': 'Filter', 'فلتر': 'Filter', 'فلتري': 'My filter', 'معاينة تقريبية': 'Approximate preview', 'الخريطة الكبيرة تعرض تقريباً': 'The main map shows an approximation',
    'العدسة تعرض النتيجة الدقيقة': 'the loupe shows the exact result', 'تعديلات سريعة': 'Quick adjustments', 'السطوع': 'Brightness', 'التباين': 'Contrast', 'التشبع': 'Saturation',
    'حرارة اللون': 'Colour temperature', 'الحدة': 'Sharpness', 'الحرارة': 'Temperature', 'الحيوية': 'Vibrance', 'إعادة ضبط': 'Reset', 'محرر الفلتر': 'Filter editor',
    'تطبيق الفلاتر': 'Apply filters', 'حفظ كفلتر': 'Save as filter', 'حفظ كفلتر جديد': 'Save as new filter', 'إضافة كخطوة': 'Add as step', 'اسم الفلتر': 'Filter name',
    'معاينة على الخريطة': 'Preview on the map', 'طُبّق الفلتر': 'Filter applied', 'أُضيف الفلتر': 'Filter added', 'أُضيفت خطوة': 'Step added', 'أُضيفت': 'Added',
    'خطأ في الفلتر': 'Filter error', 'خطأ في الكود': 'Code error', 'نوع غير معروف': 'Unknown type', 'نوع غير معروف في الخطوة': 'Unknown type in step', 'الخطوة رقم': 'Step no.',
    'غير صالح': 'invalid', 'يجب أن تكون': 'must be', 'تحذير الفلاتر': 'Filter warning', 'طبّق فلتراً جاهزاً أو اكتب فلتر': 'Apply a preset or write a filter in',
    'كما هو': 'As is', 'وضوح عالٍ': 'High clarity', 'إزالة الضباب': 'Dehaze', 'إبراز النباتات': 'Vegetation boost', 'الغطاء النباتي': 'Vegetation', 'مؤشر نباتي': 'Vegetation index',
    'المياه': 'Water', 'المسطحات المائية': 'Water bodies', 'حراري': 'Thermal', 'مخطط هندسي': 'Blueprint', 'رؤية ليلية': 'Night vision', 'خريطة قديمة': 'Vintage map', 'بني قديم': 'Sepia',
    'أبيض وأسود': 'Black & white', 'رمادي': 'Grayscale', 'الحواف': 'Edges', 'عكس': 'Invert', 'جاما': 'Gamma', 'تدوير اللون': 'Hue rotate', 'تنعيم': 'Blur', 'مستويات تلقائية': 'Auto levels',
    'تقليل الألوان': 'Posterize', 'عتبة': 'Threshold', 'لونان': 'Duotone', 'خريطة ألوان': 'Colour map', 'صبغة': 'Tint', 'حبيبات': 'Grain', 'تظليل الأطراف': 'Vignette', 'مصفوفة': 'Matrix',
    'توهج الطرق': 'Road glow', 'تلوين الطرق بالسماوي': 'Tint roads cyan', 'أسطح رمادية (طرق/أسفلت': 'Gray surfaces (roads/asphalt', 'أدوات مساعدة': 'Helpers',
    // extraction: options & export
    'الاستخراج': 'Export', 'خيارات الصورة': 'Image options', 'استخراج': 'Extract', 'استخراج الصورة': 'Extract image', 'استخراج كبير': 'Large export', 'استخراج كبير (مقسّم': 'Large export (tiled',
    'تقويم': 'Rectify', 'تقويم الشكل': 'Rectify shape', 'تقويم المنظور': 'Perspective rectification', 'قص': 'Clip', 'قص على الشكل': 'Clip to shape', 'محيط': 'Bounds', 'المستطيل المحيط': 'Bounding box',
    'يحوّل الشكل الرباعي الحر إلى صورة مستطيلة مستقيمة (تصحيح منظور': 'Turns the free quad into a straight rectangular image (perspective correction',
    'يقص الصورة على حدود الشكل تماماً': 'Clips the image exactly to the shape', 'الخارج شفاف أو بلون خلفية': 'outside is transparent or a background colour',
    'يأخذ المستطيل المحيط بالشكل كاملاً دون قص': 'Takes the whole bounding rectangle without clipping', 'الجودة': 'Quality', 'خلفية شفافة خارج الشكل': 'Transparent background outside the shape',
    'لون الخلفية': 'Background colour', 'تضمين طبقة الأسماء في الصورة': 'Include the labels layer in the image', 'رسم المعالم والمسارات والمساحات على الصورة': 'Draw landmarks, paths and areas on the image',
    'رسم المعالم والمسارات': 'Draw landmarks and paths', 'مع أسمائها': 'with their names', 'ختم حقوق المصدر على الصورة': 'Stamp source attribution on the image',
    'معاينة الاستخراج': 'Export preview', 'قبل / بعد': 'Before / after', 'تنزيل الصورة': 'Download image', 'ملف الإسناد الجغرافي': 'Georeference file', 'إسناد جغرافي': 'Georeference',
    'ملف إسناد جغرافي لبرامج': 'Georeference file for', 'ضعه بجانب الصورة بنفس الاسم': 'put it next to the image with the same name', 'نُسخت الصورة إلى الحافظة': 'Image copied to the clipboard',
    'انقر مرتين على الصورة للتبديل بين الملاءمة والحجم الحقيقي': 'Double-click the image to toggle fit / actual size', 'انقر مرتين للعرض بالحجم الحقيقي': 'Double-click for actual size',
    'جارٍ التحضير': 'Preparing', 'جارٍ التحميل': 'Loading', 'تحميل البلاطات': 'Loading tiles', 'تجهيز الشكل': 'Shaping', 'الاستخراج جارٍ': 'Export running', 'أُلغي الاستخراج': 'Export cancelled',
    'فشل الاستخراج': 'Export failed', 'فشل': 'failed', 'تعذّر': 'Could not', 'تعذّر تحميل': 'Could not load', 'بلاطة (مناطق سوداء محتملة': 'tile(s) (possible black areas',
    'تعذّر ترميز الصورة (كبيرة جداً؟': 'Could not encode the image (too large?', 'جاهز للاستخراج': 'Ready to export', 'بدقة': 'at', 'اكتمل خلال': 'completed in',
    // large export
    'الجودة الحقيقية': 'True quality', 'في تلك النقطة': 'at that point', 'انقر في أي مكان على المعاينة لرؤية الجودة الحقيقية': 'Click anywhere on the preview to see the true quality',
    'جارٍ تجهيز المعاينة العامة': 'Preparing the overview', 'تعذّرت المعاينة': 'Preview failed', 'صورة PNG واحدة': 'One PNG image', 'واحدة': 'single', 'أجزاء': 'Parts', 'أجزاء في مجلد': 'Parts in a folder',
    'حجم الجزء': 'Part size', 'صيغة الأجزاء': 'Part format', 'عدد الأجزاء': 'Number of parts', 'جزء': 'part', 'الجزء': 'Part', 'جزء في': 'part(s) in',
    'بدء الاستخراج': 'Start export', 'المتبقي': 'remaining', 'مضى': 'elapsed', 'كُتب': 'written', 'الوقت': 'Time', 'اكتمل الاستخراج الكبير': 'Large export complete',
    'تُكتب الصورة على القرص مباشرةً شريطاً بعد شريط، فلا يمتلئ الذاكرة مهما كبرت': 'The image is written to disk strip by strip, so memory never fills up however large it is',
    'تُحفظ الأجزاء مرقّمة داخل مجلد تختاره، مع ملف': 'Numbered parts are saved in a folder you choose, with a', 'يجمعها كصورة واحدة متصلة في': 'that joins them as one seamless image in',
    '، وملفات إسناد جغرافي لكل جزء': ', plus georeference files for each part', '؛ بعض عارضات الصور البسيطة لا تفتح الصور الضخمة جداً': '; some simple image viewers cannot open very large images',
    'متصفحك لا يدعم الكتابة المباشرة على القرص': 'Your browser cannot write directly to disk', 'متصفحك لا يدعم اختيار مجلد': 'Your browser cannot pick a folder',
    'متصفحك لا يكتب على القرص مباشرة؛ سيُجمَّع الملف': 'Your browser cannot write to disk directly; the file will be assembled', 'في الذاكرة وقد يتوقف': 'in memory and may stop',
    'ستُنزَّل الأجزاء واحداً تلو الآخر': 'The parts will download one by one', 'تعذّر فتح مكان الحفظ': 'Could not open the save location', 'تعذّر ترميز الجزء': 'Could not encode part',
    'التنزيلات': 'Downloads', 'متابعة؟': 'Continue?', 'في ملف': 'in a file',
    // loupe
    'عدسة الدقة': 'Resolution loupe', 'تكبير العدسة': 'Loupe magnification', 'تثبيت العدسة': 'Pin the loupe', 'مثبّتة': 'pinned', 'سريع': 'fast',
    'مرّر العجلة فوق العدسة لتغيير الدقة': 'Scroll over the loupe to change resolution', 'العدسة أسفل اليسار تعرض البكسلات الحقيقية التي ستحصل عليها': 'The loupe (bottom-left) shows the real pixels you will get',
    // help
    'طريقة الاستخدام': 'How to use', 'البحث الميداني (تبويب المعالم': 'Field research (Features tab', 'أدوات أعلى يسار الخريطة': 'tools at the top-left of the map',
    'الاسم، التصنيف، الوصف، حقول بحثية، صور ميدانية، القياسات': 'name, category, description, research fields, field photos, measurements',
    '، الطول، المساحة، مقطع الارتفاع': ', length, area, elevation profile', 'زر الفأرة الأيمن على الخريطة': 'Right-click on the map',
    'إضافة معلم، نسخ الإحداثيات، الارتفاع، استخراج صورة': 'add landmark, copy coordinates, elevation, extract image',
    'اسحب نقاط العنصر المحدد لتعديل شكله، وكل شيء يُحفظ تلقائياً داخل المتصفح ضمن': 'Drag the selected item\'s points to reshape it; everything is saved automatically in the browser under',
    'أو استورد منها بالسحب والإفلات': 'or import from them by drag & drop', '، عاين النتيجة (قبل/بعد) ثم نزّلها': ', review the result (before/after), then download it',
    'نقاط / مستطيل / مربع) ثم حدّد المنطقة': 'points / rectangle / square) then select the area', '، أو اختر': ', or choose', 'بعد تعديله (أو صورة جديدة': 'after editing it (or a new image',
    'انقر على أول نقطة للإغلاق)،': 'click the first point to close),', 'انقر مرتين للإنهاء)،': 'double-click to finish),', 'نقطة)،': 'point),', 'مرات في أي مكان) أو': 'times anywhere) or',
    'الويب': 'web', 'العربية': 'Arabic', 'ملصق': 'Pasted', 'نموذج': 'Sample', 'سيُكبَّر': 'upscaled', 'جيدة': 'Good', 'مندثرة': 'Vanished',
    'أب': 'Aa', 'تحديد': 'Select',
    'عناصر الخريطة': 'Map elements', 'العنوان والعنوان الفرعي': 'Title & subtitle', 'عنوان الخريطة (افتراضياً اسم المشروع': 'Map title (defaults to the project name',
    'عنوان فرعي (اختياري': 'Subtitle (optional', 'سهم الشمال (البوصلة': 'North arrow (compass', 'مقياس الرسم': 'Scale bar', 'مفتاح الخريطة': 'Legend',
    'المفتاح يظهر عند تفعيل': 'The legend appears when you enable', 'قبل الاستخراج': 'before exporting', 'شبكة الإحداثيات': 'Coordinate grid', 'إطار الخريطة': 'Map frame',
    'خريطة الموقع المصغرة': 'Locator (inset) map', 'المصدر والبيانات الوصفية': 'Source & metadata', 'الأبعاد الأرضية': 'Ground extent', 'ارتفاعه': 'its elevation',
    'اتجاه الشمال': 'North direction', 'نظام الإحداثيات': 'Coordinate system', 'ورق فاتح': 'Light paper', 'لا شيء': 'None', 'ارتفاع المركز': 'Centre elevation',
    'للأعلى': 'up', 'لكل بكسل': 'per pixel', 'وادٍ / مجرى سيل': 'Wadi / watercourse', 'وادٍ': 'Wadi', 'قمة جبل': 'Mountain peak',
    'سلسلة / حافة جبلية': 'Ridge', 'جبل / كتلة صخرية': 'Mountain / rock mass', 'معلم طبيعي': 'Natural feature', 'حدود إدارية': 'Administrative boundary',
    'مكان / حي': 'Place / district', 'خط متصل واحد': 'one continuous line', 'أجزاء منفصلة': 'separate parts', 'أجزاء': 'parts',
    'قواعد البيانات المفتوحة تسجّل هذا الجبل كنقطة قمّته فقط، بلا حدود مرسومة': 'Open data records this mountain only as its summit point, with no drawn outline',
    'إضافة إلى المشروع': 'Add to project', 'مسارات': 'paths', 'الوادي كاملاً': 'Whole wadi',
    'جارٍ جلب الوادي كاملاً من OpenStreetMap…': 'Fetching the whole wadi from OpenStreetMap…', 'اكتمل الوادي': 'Wadi complete', 'جزءاً من الخريطة': 'map pieces',
    'تعذّر جلب الوادي كاملاً (خوادم OpenStreetMap مشغولة) — يُعرض ما وُجد في البحث': 'Could not fetch the whole wadi (OpenStreetMap servers busy) — showing what the search found',
    'من OpenStreetMap': 'From OpenStreetMap', 'أُضيف إلى المشروع': 'Added to project', 'أجزاء في مجلد': 'parts in folder',
    'قمة بلا اسم': 'Unnamed peak', 'مجرى بلا اسم': 'Unnamed watercourse', 'حافة بلا اسم': 'Unnamed ridge',
    'قرّب الخريطة أكثر (z10 فما فوق) لعرض الأودية والجبال': 'Zoom in (z10+) to show wadis and mountains', 'جارٍ تحميل الأودية والجبال…': 'Loading wadis and mountains…',
    'مجرى ووادٍ': 'watercourses & wadis', 'قمة': 'peaks', 'المسمّاة فقط؛ قرّب لعرض الكل': 'named only; zoom in to see all',
    'تعذّر تحميل الأودية — خوادم OpenStreetMap مشغولة، حرّك الخريطة للمحاولة مجدداً': 'Could not load wadis — OpenStreetMap servers busy, move the map to retry',
    'الأودية والجبال': 'Wadis & mountains', 'رسم مجاري الأودية والحواف والقمم في المنطقة الظاهرة؛ انقر أي وادٍ لعرضه كاملاً وإضافته': 'Draws wadi channels, ridges and peaks in view; click any wadi to show it whole and add it',
    'إضافة إلى المشروع بشكله الحقيقي': 'Add to the project with its real shape', 'اضغط «الوادي كاملاً» لإعادة المحاولة': 'press «Whole wadi» to retry', 'أضف': 'Add', 'ألوان هادئة تُبرز الطبقات': 'muted colours that make layers stand out',
    'صورة يومية لأحدث يوم': 'daily image, latest day', 'أضواء المدن ليلاً': 'city lights at night', 'تظليل تضاريس مفصّل': 'detailed hillshade',
    'تظليل تضاريس داكن': 'dark hillshade', 'تضاريس فاتحة': 'light terrain', 'الرخام الأزرق': 'Blue Marble', 'تضاريس وأعماق': 'relief & bathymetry',
    'سنة صور': 'Imagery year of', 'طي اللوحة الجانبية': 'Collapse side panel', 'حجم أصغر': 'Smaller', 'حجم أكبر': 'Larger', 'طي العدسة': 'Collapse loupe', 'إظهار العدسة': 'Show loupe', 'جارٍ تجهيز عناصر الخريطة…': 'Preparing map elements…', 'داكن': 'Dark', 'تدوير': 'Rotate', 'عكس عقارب الساعة': 'counter-clockwise', 'مع عقارب الساعة': 'clockwise', 'تاريخ الإخراج': 'Exported on', 'تعذّر رسم عناصر الخريطة': 'Could not draw map elements', 'الدقة، الأبعاد الأرضية، المساحة، المركز، ارتفاعه، اتجاه الشمال، نظام الإحداثيات': 'resolution, ground extent, area, centre, its elevation, north direction, coordinate system',
    'اسحب لتدوير الخريطة': 'Drag to rotate the map', 'انقر للعودة إلى الشمال': 'click to reset north', 'تدوير 15° عكس عقارب الساعة': 'Rotate 15° counter-clockwise', 'تدوير 15° مع عقارب الساعة': 'Rotate 15° clockwise',
    'العجلة تدوير الخريطة': 'wheel rotates the map', 'إعادة الشمال للأعلى': 'reset north up', 'العجلة': 'wheel',
    'الأسماء والطبقات فوق الخريطة': 'Labels & overlays on the map', 'المدن والقرى والحدود': 'Cities, villages & borders', 'مع أسماء الجبال والمعالم البارزة': 'with mountain and landmark names',
    'الطرق وأسماء الشوارع': 'Roads & street names', 'الطرق السريعة والشوارع وأرقامها': 'Highways, streets and their numbers', 'تضاريس الجبال (تظليل': 'Mountain relief (hillshade',
    'يُبرز الجبال والأودية فوق أي خريطة': 'Highlights mountains and valleys on any map', 'أسماء البحار والمحيطات': 'Sea & ocean names', 'البحار والخلجان والتضاريس البحرية': 'Seas, gulfs and undersea features',
    'إظهار الكل': 'Show all', 'إخفاء الكل': 'Hide all', 'تضمين الطبقات الظاهرة': 'Include the visible overlays', 'في الصورة': 'in the image', 'تضمين الطبقات في الصورة (لا توجد طبقة ظاهرة': 'Include overlays in the image (none visible',
    'إخفاء / إظهار اللوحة الجانبية': 'Hide / show the side panel', 'إظهار اللوحة الجانبية': 'Show the side panel', 'إخفاء اللوحة الجانبية': 'Hide the side panel',
    'تاريخ الصورة الفضائية': 'Imagery date', 'صور تاريخية بالتاريخ': 'historical imagery by date', 'صورة بتاريخ': 'Imagery dated', 'تعذّر تحميل قائمة تواريخ': 'Could not load the dates list of',
    'فسيفساء بلا غيوم': 'cloudless mosaic', 'فسيفساء': 'mosaic',
    'الجبال': 'Mountains', 'الآبار': 'Wells', 'منطقة الدراسة': 'Study area', 'درب قديم': 'Old trail', 'معلم نقطي': 'point landmark', 'زيارة ميدانية': 'Field visit',
  };
  MC.EN = EN;

  const AR = /[؀-ۿ]/;
  const RUN = /[؀-ۿﭐ-﷿ﹰ-﻿]+(?:[\s،؛()/\-]+[؀-ۿﭐ-﷿ﹰ-﻿]+)*/g;
  const WORD = /[؀-ۿﭐ-﷿ﹰ-﻿]+|[^؀-ۿﭐ-﷿ﹰ-﻿]+/g;
  const isWord = (w) => AR.test(w);
  const lookup = (k) => EN[k] || EN[k.trim()] || null;

  // translate one Arabic run: whole phrase if known, else greedy longest word-window matches
  function translateRun(run) {
    const hit = lookup(run);
    if (hit) return hit;
    const tok = run.match(WORD) || [];
    const out = [];
    for (let i = 0; i < tok.length;) {
      if (!isWord(tok[i])) { out.push(tok[i]); i++; continue; }
      let done = false;
      for (let j = tok.length; j > i; j--) {
        if (!isWord(tok[j - 1])) continue;
        const t = lookup(tok.slice(i, j).join(''));
        if (t) { out.push(t); i = j; done = true; break; }
      }
      if (!done) { out.push(tok[i]); i++; }
    }
    return out.join('');
  }
  function tr(s) {
    if (MC.lang !== 'en' || typeof s !== 'string' || !AR.test(s)) return s;
    return s.replace(RUN, translateRun).replace(/\u060C/g, ',').replace(/\u061B/g, ';');
  }
  MC.t = tr;
  MC.setLang = function (l) {
    try {
      const s = JSON.parse(localStorage.getItem('earthlens.v1') || '{}');
      s.lang = l;
      localStorage.setItem('earthlens.v1', JSON.stringify(s));
    } catch (e) {}
    if (MC.util && MC.util.save) { MC.state.lang = l; MC.util.save(); }
    location.reload();
  };
  if (MC.lang !== 'en') return;

  // ---- English mode: translate the live DOM ---------------------------------
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  // user content stays as written
  const RAW = '.fx-item b, .fname, .search-results, #searchResults, textarea, [contenteditable], .leaflet-tooltip.fx-label, .fx-label, .photo-cap, #photoCaption, [data-raw], .ed-desc, .fields-list input, script, style';
  const ATTRS = ['title', 'placeholder', 'label', 'aria-label', 'alt'];
  function skip(el) { return el && el.closest && el.closest(RAW); }
  function doText(n) {
    if (!AR.test(n.nodeValue) || skip(n.parentElement)) return;
    const v = tr(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  function doAttrs(el) {
    if (skip(el)) return;
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && AR.test(v)) { const w = tr(v); if (w !== v) el.setAttribute(a, w); } // writing an unchanged value would re-trigger the observer forever
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) n.nodeType === 3 ? doText(n) : doAttrs(n);
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  function start() {
    document.title = tr(document.title);
    const lp = document.getElementById('loupe');
    if (lp) lp.dir = 'ltr';
    walk(document.body);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  // native dialogs
  const P = window.prompt, C = window.confirm, A = window.alert;
  window.prompt = (m, d) => P.call(window, tr(m), d);
  window.confirm = (m) => C.call(window, tr(m));
  window.alert = (m) => A.call(window, tr(m));
})();
