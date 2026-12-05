import type { Lang } from "./i18n";

export type LegalSlug = "privacy" | "terms" | "returns" | "shipping" | "faq" | "contact";
export type Block = { heading: string; body: string[] };
export type LegalDoc = { title: string; intro: string; blocks: Block[]; updated: string };

export const legalLinks: { slug: LegalSlug; href: string; ar: string; en: string }[] = [
  { slug: "privacy", href: "/privacy", ar: "سياسة الخصوصية", en: "Privacy policy" },
  { slug: "terms", href: "/terms", ar: "الشروط والأحكام", en: "Terms and conditions" },
  { slug: "returns", href: "/returns", ar: "سياسة الاستبدال والاسترجاع", en: "Returns and exchanges" },
  { slug: "shipping", href: "/shipping", ar: "سياسة الشحن والتوصيل", en: "Shipping and delivery" },
  { slug: "faq", href: "/faq", ar: "الأسئلة الشائعة", en: "FAQ" },
  { slug: "contact", href: "/contact", ar: "تواصل معنا", en: "Contact us" },
];

const ar: Record<Exclude<LegalSlug, "contact">, LegalDoc> = {
  privacy: {
    title: "سياسة الخصوصية",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "إحنا في A&Z Girls Fashion بنستخدم بياناتك عشان نجهّز طلبك ونوصّله، وبس. الصفحة دي بتوضّح إيه اللي بنجمعه وإزاي بنستخدمه.",
    blocks: [
      { heading: "البيانات اللي بنجمعها", body: ["الاسم، رقم الموبايل، العنوان، المحافظة، وتفاصيل الطلب (المنتجات والمقاسات والكميات).", "مبنطلبش أي بيانات بنكية، لأن الدفع عند الاستلام."] },
      { heading: "بنستخدم بياناتك في إيه", body: ["تجهيز الطلب وتوصيله على العنوان اللي كتبتيه.", "التواصل معاكي على الموبايل لتأكيد الطلب أو تعديله أو متابعة الاستبدال والاسترجاع.", "معرفة آرائك لتحسين المنتجات والخدمة."] },
      { heading: "مين بيشوف بياناتك", body: ["بيانات التوصيل (الاسم والموبايل والعنوان) بتوصل للمندوب أو شركة الشحن عشان يسلّموا الطلب.", "مبنبيعش بياناتك ومبنشاركهاش مع أي جهة للإعلانات."] },
      { heading: "الكوكيز والتخزين", body: ["بنستخدم تخزين المتصفح عشان نحفظ السلة واللغة والوضع الفاتح أو الداكن، مش تتبّع إعلاني."] },
      { heading: "حذف بياناتك", body: ["تقدري تطلبي حذف بياناتك أو تعديلها في أي وقت من صفحة تواصل معنا، وبنحتفظ ببيانات الطلبات المكتملة للمحاسبة فقط."] },
    ],
  },
  terms: {
    title: "الشروط والأحكام",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "باستخدامك متجر A&Z Girls Fashion معناها إنك موافقة على الشروط دي. بنحاول نكون واضحين ومختصرين.",
    blocks: [
      { heading: "الأسعار", body: ["كل الأسعار بالجنيه المصري.", "سعر الشحن بيتحدد حسب المحافظة وبيظهر في صفحة إتمام الطلب بعد اختيار المحافظة."] },
      { heading: "تأكيد الطلب", body: ["الطلب بيتسجل من الموقع، وبيتأكد بعد ما نتواصل معاكي على الموبايل.", "لو مقدرناش نوصلك على الرقم اللي كتبتيه، الطلب ممكن يتأجل أو يتلغي."] },
      { heading: "الدفع", body: ["الدفع عند الاستلام متاح لكل المحافظات.", "الدفع بالكارت لسه مش متاح، وهنعلن أول ما يشتغل."] },
      { heading: "المنتجات والصور", body: ["الصور توضيحية، واللون ممكن يختلف بسيط حسب شاشة الموبايل.", "لو منتج خلص من المخزن قبل التأكيد بنبلغك ونقترح بديل."] },
      { heading: "استخدام المحتوى", body: ["صور المنتجات والنصوص ملك المتجر، ومينفعش تستخدميها في نشاط تجاري من غير إذن."] },
    ],
  },
  returns: {
    title: "سياسة الاستبدال والاسترجاع",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "يهمنا تكوني مبسوطة بالطلب. لو حاجة مش مناسبة، إحنا معاكي.",
    blocks: [
      { heading: "الاستبدال والاسترجاع", body: ["تقدري تستبدلي أو ترجّعي المنتج حسب الشروط دي، وبنستلمه ونراجعه قبل ما نأكد الاستبدال أو الاسترجاع."] },
      { heading: "حالة المنتج", body: ["المنتج لازم يكون بحالته الأصلية، متلبسش، وبتيكيت السعر والكارت.", "المنتجات اللي عليها خصم نهائي مش قابلة للاسترجاع إلا لو فيها عيب تصنيع."] },
      { heading: "خطوات الاستبدال", body: ["كلّمينا على رقم المتجر أو من صفحة تواصل معنا، وابعتي رقم الطلب والسبب.", "بنحدد معاكي ميعاد استلام المنتج، وبعد المراجعة بنبعت البديل أو بنرجّع المبلغ."] },
      { heading: "مصاريف الشحن", body: ["لو المنتج فيه عيب أو وصلك غلط، الشحن علينا.", "لو الاستبدال بسبب المقاس أو تغيير الرأي، شحن الاسترجاع عليك."] },
      { heading: "استرداد المبلغ", body: ["بعد استلام المنتج ومراجعته بنرجع المبلغ كاش أو تحويل حسب الاتفاق، وبنبلغك أول ما يترجع."] },
    ],
  },
  shipping: {
    title: "سياسة الشحن والتوصيل",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "بنوصّل لكل محافظات مصر عن طريق مندوب، والدفع عند الاستلام.",
    blocks: [
      { heading: "التوصيل", body: ["بنبدأ نجهّز الطلب أول ما يتأكد، وبنوصّله على العنوان اللي كتبتيه.", "المحافظات البعيدة أو الظروف الخاصة ممكن تأخد وقت أطول، وبنبلغك لو حصل تأخير."] },
      { heading: "سعر الشحن", body: ["سعر الشحن بيتحدد حسب المحافظة، وبيظهر في صفحة إتمام الطلب بعد ما تختاري المحافظة.", "بعض المحافظات ليها شحن مجاني عند تجاوز حد معين، وده بيتحسب تلقائي في إتمام الطلب."] },
      { heading: "الدفع", body: ["الدفع عند الاستلام للمندوب، فمش محتاجة تدفعي أي حاجة قبل ما تشوفي الطلب."] },
    ],
  },
  faq: {
    title: "الأسئلة الشائعة",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "أكتر حاجات بتتسأل. لو سؤالك مش هنا، كلمينا من صفحة تواصل معنا.",
    blocks: [
      { heading: "إزاي أطلب؟", body: ["اختاري المنتج، حددي المقاس واللون، ضيفيه للسلة، وبعدين كملي الاسم والموبايل والعنوان والمحافظة."] },
      { heading: "أتابع طلبي إزاي؟", body: ["من صفحة تتبعي طلبك، اكتبي رقم الطلب ورقم الموبايل اللي طلبتي بيه وبيظهرلك حالة الطلب."] },
      { heading: "أدفع إزاي؟", body: ["الدفع عند الاستلام حاليًا لكل المحافظات. الدفع بالكارت هيبقى متاح قريب."] },
      { heading: "المقاسات إيه؟", body: ["كل منتج مكتوب عليه المقاسات المتاحة بالسنتيمترات ومن 4 لـ 12 سنة، والكميات المتوفرة بتظهر في صفحة المنتج."] },
      { heading: "المنتج مكتوب عليه خلص من المخزن؟", body: ["معناها الكمية خلصت في المقاس أو اللون ده. جرّبي مقاس أو لون تاني، أو كلمينا نبلغك أول ما يتوفر."] },
      { heading: "أغيّر المقاس بعد الطلب؟", body: ["قبل ما الطلب يتشحن، كلّمينا على الموبايل وبنعدّل المقاس لو متوفر. بعد الشحن بنعملك استبدال."] },
    ],
  },
};

const en: Record<Exclude<LegalSlug, "contact">, LegalDoc> = {
  privacy: {
    title: "Privacy policy",
    updated: "Last updated: December 2026",
    intro: "At A&Z Girls Fashion we use your details to prepare and deliver your order, nothing more. Here is exactly what we collect and why.",
    blocks: [
      { heading: "What we collect", body: ["Name, mobile number, address, governorate and the order itself (items, sizes, quantities).", "We never ask for card or bank details, because payment is cash on delivery."] },
      { heading: "How we use it", body: ["To prepare and deliver your order to the address you gave us.", "To call or message you about confirming, changing or returning the order.", "To understand what you like so we can improve the products."] },
      { heading: "Who sees it", body: ["Your name, mobile and address go to the courier so the order can be delivered.", "We never sell your details or share them for advertising."] },
      { heading: "Cookies and storage", body: ["Browser storage keeps your cart, language and light or dark choice. No advertising tracking."] },
      { heading: "Deleting your data", body: ["You can ask us to correct or delete your details any time from the contact page. Completed orders stay on record for accounting only."] },
    ],
  },
  terms: {
    title: "Terms and conditions",
    updated: "Last updated: December 2026",
    intro: "By using the A&Z Girls Fashion store you agree to these terms. We keep them short and clear.",
    blocks: [
      { heading: "Prices", body: ["All prices are in Egyptian pounds.", "Delivery cost depends on the governorate and appears at checkout once you pick one."] },
      { heading: "Confirming an order", body: ["Orders are placed on the site and confirmed after we speak to you on the phone.", "If we cannot reach you on the number you gave, the order may be delayed or cancelled."] },
      { heading: "Payment", body: ["Cash on delivery is available in every governorate.", "Card payment is not live yet; we will announce it when it is."] },
      { heading: "Products and photos", body: ["Photos are for illustration; colours can vary slightly between screens.", "If an item sells out before we confirm, we tell you and suggest an alternative."] },
      { heading: "Content", body: ["Product photos and text belong to the store and may not be used commercially without permission."] },
    ],
  },
  returns: {
    title: "Returns and exchanges",
    updated: "Last updated: December 2026",
    intro: "We want you to be happy with your order. If something is not right, we will sort it out.",
    blocks: [
      { heading: "Exchanges and returns", body: ["You can exchange or return an item under these terms; we receive and check it before confirming the exchange or refund."] },
      { heading: "Item condition", body: ["Items must be unworn, in their original condition, with the price tag and card.", "Final-sale items can only be returned if they have a manufacturing fault."] },
      { heading: "How to return", body: ["Message us on the store number or from the contact page with your order number and the reason.", "We arrange a pickup, check the item, then send the replacement or refund."] },
      { heading: "Delivery cost", body: ["If the item is faulty or we sent the wrong one, we cover delivery.", "If you are changing size or mind, return delivery is on you."] },
      { heading: "Refunds", body: ["Once we receive and check the item we return the money in cash or by transfer as agreed, and tell you as soon as it goes back."] },
    ],
  },
  shipping: {
    title: "Shipping and delivery",
    updated: "Last updated: December 2026",
    intro: "We deliver across Egypt by courier, with cash on delivery.",
    blocks: [
      { heading: "Delivery", body: ["We start preparing the order as soon as it is confirmed and deliver it to the address you gave us.", "Remote governorates or special circumstances can take longer; we tell you if anything delays."] },
      { heading: "Delivery cost", body: ["Cost depends on the governorate and appears at checkout once you pick one.", "Some governorates are free above a set order value, calculated automatically at checkout."] },
      { heading: "Payment", body: ["You pay the courier on delivery, so nothing is due before you see the order."] },
    ],
  },
  faq: {
    title: "FAQ",
    updated: "Last updated: December 2026",
    intro: "The questions we get most. If yours is not here, message us from the contact page.",
    blocks: [
      { heading: "How do I order?", body: ["Pick the item, choose size and colour, add it to the cart, then fill in your name, mobile, address and governorate."] },
      { heading: "How do I track my order?", body: ["Open the track page, enter the order number and the mobile you ordered with, and you will see the current status."] },
      { heading: "How do I pay?", body: ["Cash on delivery in every governorate for now. Card payment is coming."] },
      { heading: "What sizes do you have?", body: ["Every product lists its available sizes in centimetres, from 4 to 12 years, and the page shows what is in stock."] },
      { heading: "An item says sold out?", body: ["That size or colour has run out. Try another one, or message us and we will tell you when it is back."] },
      { heading: "Can I change the size after ordering?", body: ["Before it ships, call us and we change it if it is available. After shipping we handle it as an exchange."] },
    ],
  },
};

export const legal: Record<Lang, Record<Exclude<LegalSlug, "contact">, LegalDoc>> = { ar, en };

export const contactCopy = {
  ar: {
    title: "تواصل معنا",
    updated: "آخر تحديث: ديسمبر 2026",
    intro: "عندك سؤال عن طلب أو مقاس أو استبدال؟ إحنا هنا. اختاري الطريقة اللي تريحك.",
    whatsapp: "واتساب",
    call: "اتصال",
    email: "إيميل",
    hoursHeading: "مواعيد الرد",
    hours: "بنرد على الرسائل والاتصالات في أيام العمل. لو كلّمتينا بره المواعيد بنرد عليك أول ما نفتح.",
    phoneHeading: "رقم المتجر",
    hoursLabel: "مواعيد الرد",
    formHeading: "ابعتلنا رسالة",
    formHint: "اكتبي رسالتك وهنفتح واتساب ومعاها كل التفاصيل جاهزة، مش محتاجة تكتبيها تاني.",
    formName: "الاسم",
    formPhone: "رقم الموبايل",
    formMessage: "الرسالة",
    formSubmit: "ابعت على واتساب",
    formNamePh: "اسمك",
    formPhonePh: "01xxxxxxxxx",
    formMessagePh: "اكتبي سؤالك أو تفاصيل الطلب",
    formGreeting: "السلام عليكم، أنا",
    faqLink: "الأسئلة الشائعة",
    trackLink: "تتبعي طلبك",
    missing: "رقم التواصل هيتضاف قريب. تقدري تسيبلنا رسالة من صفحة تتبعي طلبك أو ترجعي لنا هنا بعد شوية.",
  },
  en: {
    title: "Contact us",
    updated: "Last updated: December 2026",
    intro: "A question about an order, a size or a return? We are here. Pick whichever is easiest.",
    whatsapp: "WhatsApp",
    call: "Call",
    email: "Email",
    hoursHeading: "Reply times",
    hours: "We answer messages and calls on working days. Anything sent outside those hours gets a reply when we open.",
    phoneHeading: "Store number",
    hoursLabel: "Reply times",
    formHeading: "Send us a message",
    formHint: "Write your message and we open WhatsApp with everything filled in, no need to retype it.",
    formName: "Name",
    formPhone: "Mobile",
    formMessage: "Message",
    formSubmit: "Send on WhatsApp",
    formNamePh: "Your name",
    formPhonePh: "01xxxxxxxxx",
    formMessagePh: "Your question or order details",
    formGreeting: "Hello, I am",
    faqLink: "FAQ",
    trackLink: "Track order",
    missing: "Our contact number is coming shortly. You can reach us here again later.",
  },
};
