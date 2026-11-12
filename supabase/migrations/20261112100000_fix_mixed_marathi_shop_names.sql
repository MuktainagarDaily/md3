-- Replace half-English Marathi shop names with full Devanagari versions.
UPDATE public.shop_translations SET name = 'मॉन्जिनीस केक दुकान 🎂' WHERE locale = 'mr' AND name = 'Monginis केक दुकान 🎂';
UPDATE public.shop_translations SET name = 'मॉन्जिनीस केक दुकान' WHERE locale = 'mr' AND name = 'Monginis केक दुकान';
UPDATE public.shop_translations SET name = 'शेतकरी ताज्या भाज्या आणि फळे' WHERE locale = 'mr' AND name = 'Shetkari ताज्या भाज्या आणि फळे';
UPDATE public.shop_translations SET name = 'सिद्धी होम डेकोर आणि पडदे' WHERE locale = 'mr' AND name = 'Siddhi मुख्यपृष्ठ सजावट आणि पडदे';
UPDATE public.shop_translations SET name = 'स्टील वर्ल्ड कपाट आणि रॅक्स' WHERE locale = 'mr' AND name = 'स्टील वर्ल्ड Almirah आणि Racks';
UPDATE public.shop_translations SET name = 'माऊली रुचिरा मेस आणि स्टुडंट डिनर' WHERE locale = 'mr' AND name = 'Mauli Ruchira Mess & स्टुडंट डिनर';
