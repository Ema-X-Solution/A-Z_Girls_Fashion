// Default content for the store pages, mirrored from the storefront copy so a fresh
// database starts with the pages the store already had. The owner edits them from the
// dashboard afterwards; nothing here is read once the pages exist in the database.
export const storePageDefaults = [
  {
    "slug": "privacy",
    "kind": "doc",
    "position": 0,
    "titleAr": "سياسة الخصوصية",
    "titleEn": "Privacy policy",
    "introAr": "إحنا في A&Z Girls Fashion بنستخدم بياناتك عشان نجهّز طلبك ونوصّله، وبس. الصفحة دي بتوضّح إيه اللي بنجمعه وإزاي بنستخدمه.",
    "introEn": "At A&Z Girls Fashion we use your details to prepare and deliver your order, nothing more. Here is exactly what we collect and why.",
    "sections": [
      {
        "position": 0,
        "titleAr": "البيانات اللي بنجمعها",
        "titleEn": "What we collect",
        "bodyAr": "الاسم، رقم الموبايل، العنوان، المحافظة، وتفاصيل الطلب (المنتجات والمقاسات والكميات).\nمبنطلبش أي بيانات بنكية، لأن الدفع عند الاستلام.",
        "bodyEn": "Name, mobile number, address, governorate and the order itself (items, sizes, quantities).\nWe never ask for card or bank details, because payment is cash on delivery."
      },
      {
        "position": 1,
        "titleAr": "بنستخدم بياناتك في إيه",
        "titleEn": "How we use it",
        "bodyAr": "تجهيز الطلب وتوصيله على العنوان اللي كتبتيه.\nالتواصل معاكي على الموبايل لتأكيد الطلب أو تعديله أو متابعة الاستبدال والاسترجاع.\nمعرفة آرائك لتحسين المنتجات والخدمة.",
        "bodyEn": "To prepare and deliver your order to the address you gave us.\nTo call or message you about confirming, changing or returning the order.\nTo understand what you like so we can improve the products."
      },
      {
        "position": 2,
        "titleAr": "مين بيشوف بياناتك",
        "titleEn": "Who sees it",
        "bodyAr": "بيانات التوصيل (الاسم والموبايل والعنوان) بتوصل للمندوب أو شركة الشحن عشان يسلّموا الطلب.\nمبنبيعش بياناتك ومبنشاركهاش مع أي جهة للإعلانات.",
        "bodyEn": "Your name, mobile and address go to the courier so the order can be delivered.\nWe never sell your details or share them for advertising."
      },
      {
        "position": 3,
        "titleAr": "الكوكيز والتخزين",
        "titleEn": "Cookies and storage",
        "bodyAr": "بنستخدم تخزين المتصفح عشان نحفظ السلة واللغة والوضع الفاتح أو الداكن، مش تتبّع إعلاني.",
        "bodyEn": "Browser storage keeps your cart, language and light or dark choice. No advertising tracking."
      },
      {
        "position": 4,
        "titleAr": "حذف بياناتك",
        "titleEn": "Deleting your data",
        "bodyAr": "تقدري تطلبي حذف بياناتك أو تعديلها في أي وقت من صفحة تواصل معنا، وبنحتفظ ببيانات الطلبات المكتملة للمحاسبة فقط.",
        "bodyEn": "You can ask us to correct or delete your details any time from the contact page. Completed orders stay on record for accounting only."
      }
    ]
  },
  {
    "slug": "terms",
    "kind": "doc",
    "position": 1,
    "titleAr": "الشروط والأحكام",
    "titleEn": "Terms and conditions",
    "introAr": "باستخدامك متجر A&Z Girls Fashion معناها إنك موافقة على الشروط دي. بنحاول نكون واضحين ومختصرين.",
    "introEn": "By using the A&Z Girls Fashion store you agree to these terms. We keep them short and clear.",
    "sections": [
      {
        "position": 0,
        "titleAr": "الأسعار",
        "titleEn": "Prices",
        "bodyAr": "كل الأسعار بالجنيه المصري.\nسعر الشحن بيتحدد حسب المحافظة وبيظهر في صفحة إتمام الطلب بعد اختيار المحافظة.",
        "bodyEn": "All prices are in Egyptian pounds.\nDelivery cost depends on the governorate and appears at checkout once you pick one."
      },
      {
        "position": 1,
        "titleAr": "تأكيد الطلب",
        "titleEn": "Confirming an order",
        "bodyAr": "الطلب بيتسجل من الموقع، وبيتأكد بعد ما نتواصل معاكي على الموبايل.\nلو مقدرناش نوصلك على الرقم اللي كتبتيه، الطلب ممكن يتأجل أو يتلغي.",
        "bodyEn": "Orders are placed on the site and confirmed after we speak to you on the phone.\nIf we cannot reach you on the number you gave, the order may be delayed or cancelled."
      },
      {
        "position": 2,
        "titleAr": "الدفع",
        "titleEn": "Payment",
        "bodyAr": "الدفع عند الاستلام متاح لكل المحافظات.\nالدفع بالكارت لسه مش متاح، وهنعلن أول ما يشتغل.",
        "bodyEn": "Cash on delivery is available in every governorate.\nCard payment is not live yet; we will announce it when it is."
      },
      {
        "position": 3,
        "titleAr": "المنتجات والصور",
        "titleEn": "Products and photos",
        "bodyAr": "الصور توضيحية، واللون ممكن يختلف بسيط حسب شاشة الموبايل.\nلو منتج خلص من المخزن قبل التأكيد بنبلغك ونقترح بديل.",
        "bodyEn": "Photos are for illustration; colours can vary slightly between screens.\nIf an item sells out before we confirm, we tell you and suggest an alternative."
      },
      {
        "position": 4,
        "titleAr": "استخدام المحتوى",
        "titleEn": "Content",
        "bodyAr": "صور المنتجات والنصوص ملك المتجر، ومينفعش تستخدميها في نشاط تجاري من غير إذن.",
        "bodyEn": "Product photos and text belong to the store and may not be used commercially without permission."
      }
    ]
  },
  {
    "slug": "returns",
    "kind": "doc",
    "position": 2,
    "titleAr": "سياسة الاستبدال والاسترجاع",
    "titleEn": "Returns and exchanges",
    "introAr": "يهمنا تكوني مبسوطة بالطلب. لو حاجة مش مناسبة، إحنا معاكي.",
    "introEn": "We want you to be happy with your order. If something is not right, we will sort it out.",
    "sections": [
      {
        "position": 0,
        "titleAr": "الاستبدال والاسترجاع",
        "titleEn": "Exchanges and returns",
        "bodyAr": "تقدري تستبدلي أو ترجّعي المنتج حسب الشروط دي، وبنستلمه ونراجعه قبل ما نأكد الاستبدال أو الاسترجاع.",
        "bodyEn": "You can exchange or return an item under these terms; we receive and check it before confirming the exchange or refund."
      },
      {
        "position": 1,
        "titleAr": "حالة المنتج",
        "titleEn": "Item condition",
        "bodyAr": "المنتج لازم يكون بحالته الأصلية، متلبسش، وبتيكيت السعر والكارت.\nالمنتجات اللي عليها خصم نهائي مش قابلة للاسترجاع إلا لو فيها عيب تصنيع.",
        "bodyEn": "Items must be unworn, in their original condition, with the price tag and card.\nFinal-sale items can only be returned if they have a manufacturing fault."
      },
      {
        "position": 2,
        "titleAr": "خطوات الاستبدال",
        "titleEn": "How to return",
        "bodyAr": "كلّمينا على رقم المتجر أو من صفحة تواصل معنا، وابعتي رقم الطلب والسبب.\nبنحدد معاكي ميعاد استلام المنتج، وبعد المراجعة بنبعت البديل أو بنرجّع المبلغ.",
        "bodyEn": "Message us on the store number or from the contact page with your order number and the reason.\nWe arrange a pickup, check the item, then send the replacement or refund."
      },
      {
        "position": 3,
        "titleAr": "مصاريف الشحن",
        "titleEn": "Delivery cost",
        "bodyAr": "لو المنتج فيه عيب أو وصلك غلط، الشحن علينا.\nلو الاستبدال بسبب المقاس أو تغيير الرأي، شحن الاسترجاع عليك.",
        "bodyEn": "If the item is faulty or we sent the wrong one, we cover delivery.\nIf you are changing size or mind, return delivery is on you."
      },
      {
        "position": 4,
        "titleAr": "استرداد المبلغ",
        "titleEn": "Refunds",
        "bodyAr": "بعد استلام المنتج ومراجعته بنرجع المبلغ كاش أو تحويل حسب الاتفاق، وبنبلغك أول ما يترجع.",
        "bodyEn": "Once we receive and check the item we return the money in cash or by transfer as agreed, and tell you as soon as it goes back."
      }
    ]
  },
  {
    "slug": "shipping",
    "kind": "doc",
    "position": 3,
    "titleAr": "سياسة الشحن والتوصيل",
    "titleEn": "Shipping and delivery",
    "introAr": "بنوصّل لكل محافظات مصر عن طريق مندوب، والدفع عند الاستلام.",
    "introEn": "We deliver across Egypt by courier, with cash on delivery.",
    "sections": [
      {
        "position": 0,
        "titleAr": "التوصيل",
        "titleEn": "Delivery",
        "bodyAr": "بنبدأ نجهّز الطلب أول ما يتأكد، وبنوصّله على العنوان اللي كتبتيه.\nالمحافظات البعيدة أو الظروف الخاصة ممكن تأخد وقت أطول، وبنبلغك لو حصل تأخير.",
        "bodyEn": "We start preparing the order as soon as it is confirmed and deliver it to the address you gave us.\nRemote governorates or special circumstances can take longer; we tell you if anything delays."
      },
      {
        "position": 1,
        "titleAr": "سعر الشحن",
        "titleEn": "Delivery cost",
        "bodyAr": "سعر الشحن بيتحدد حسب المحافظة، وبيظهر في صفحة إتمام الطلب بعد ما تختاري المحافظة.\nبعض المحافظات ليها شحن مجاني عند تجاوز حد معين، وده بيتحسب تلقائي في إتمام الطلب.",
        "bodyEn": "Cost depends on the governorate and appears at checkout once you pick one.\nSome governorates are free above a set order value, calculated automatically at checkout."
      },
      {
        "position": 2,
        "titleAr": "الدفع",
        "titleEn": "Payment",
        "bodyAr": "الدفع عند الاستلام للمندوب، فمش محتاجة تدفعي أي حاجة قبل ما تشوفي الطلب.",
        "bodyEn": "You pay the courier on delivery, so nothing is due before you see the order."
      }
    ]
  },
  {
    "slug": "faq",
    "kind": "faq",
    "position": 4,
    "titleAr": "الأسئلة الشائعة",
    "titleEn": "FAQ",
    "introAr": "أكتر حاجات بتتسأل. لو سؤالك مش هنا، كلمينا من صفحة تواصل معنا.",
    "introEn": "The questions we get most. If yours is not here, message us from the contact page.",
    "sections": [
      {
        "position": 0,
        "titleAr": "إزاي أطلب؟",
        "titleEn": "How do I order?",
        "bodyAr": "اختاري المنتج، حددي المقاس واللون، ضيفيه للسلة، وبعدين كملي الاسم والموبايل والعنوان والمحافظة.",
        "bodyEn": "Pick the item, choose size and colour, add it to the cart, then fill in your name, mobile, address and governorate."
      },
      {
        "position": 1,
        "titleAr": "أتابع طلبي إزاي؟",
        "titleEn": "How do I track my order?",
        "bodyAr": "من صفحة تتبعي طلبك، اكتبي رقم الطلب ورقم الموبايل اللي طلبتي بيه وبيظهرلك حالة الطلب.",
        "bodyEn": "Open the track page, enter the order number and the mobile you ordered with, and you will see the current status."
      },
      {
        "position": 2,
        "titleAr": "أدفع إزاي؟",
        "titleEn": "How do I pay?",
        "bodyAr": "الدفع عند الاستلام حاليًا لكل المحافظات. الدفع بالكارت هيبقى متاح قريب.",
        "bodyEn": "Cash on delivery in every governorate for now. Card payment is coming."
      },
      {
        "position": 3,
        "titleAr": "المقاسات إيه؟",
        "titleEn": "What sizes do you have?",
        "bodyAr": "كل منتج مكتوب عليه المقاسات المتاحة بالسنتيمترات ومن 4 لـ 12 سنة، والكميات المتوفرة بتظهر في صفحة المنتج.",
        "bodyEn": "Every product lists its available sizes in centimetres, from 4 to 12 years, and the page shows what is in stock."
      },
      {
        "position": 4,
        "titleAr": "المنتج مكتوب عليه خلص من المخزن؟",
        "titleEn": "An item says sold out?",
        "bodyAr": "معناها الكمية خلصت في المقاس أو اللون ده. جرّبي مقاس أو لون تاني، أو كلمينا نبلغك أول ما يتوفر.",
        "bodyEn": "That size or colour has run out. Try another one, or message us and we will tell you when it is back."
      },
      {
        "position": 5,
        "titleAr": "أغيّر المقاس بعد الطلب؟",
        "titleEn": "Can I change the size after ordering?",
        "bodyAr": "قبل ما الطلب يتشحن، كلّمينا على الموبايل وبنعدّل المقاس لو متوفر. بعد الشحن بنعملك استبدال.",
        "bodyEn": "Before it ships, call us and we change it if it is available. After shipping we handle it as an exchange."
      }
    ]
  }
];
