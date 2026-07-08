## Goal

Make the existing shop search understand common natural-language phrases (e.g. "cake" → Bakery, "medicine" → Medical, "phone repair" → Electronics + Repair) without any LLM call. Purely a client-side synonym map that expands the query before it hits the existing fuzzy search.

## Approach

Add a small synonym dictionary and expand the raw query into an OR-tokenized query, then feed it to the current `fuzzySearchShops` pipeline. Zero backend changes, zero LLM cost, works offline, bilingual (EN + MR).

## Changes

### 1. New file: `src/lib/searchSynonyms.ts`

- Export `SYNONYM_MAP: Record<string, string[]>` — user phrase → target category/keyword tokens. Bilingual entries, e.g.:
  - `cake, birthday cake, pastry, केक` → `bakery, cake, bread`
  - `medicine, tablet, dawa, दवा, औषध` → `medical, pharmacy, chemist`
  - `phone repair, mobile repair` → `electronics, mobile, repair`
  - `haircut, shave` → `salon, saloon`
  - `sabji, vegetables, भाजी` → `vegetable, fruit`
  - `milk, दूध` → `dairy, milk`
  - ~25–35 curated entries mirroring the keywords already in `CategoryIcon`'s `KEYWORD_MAP` so coverage matches existing categories.
- Export `expandQuery(query: string): string` that:
  1. Lowercases the query.
  2. For each synonym key that matches as a whole-word / substring, appends its target tokens.
  3. Returns the original query + space-joined expansions (dedup'd). Original text is preserved so name matches still win via the existing tiered ranking.
- Export `hasSynonymHit(query): boolean` for optional UI badge ("Showing results for: cake → bakery") later — not wired yet, kept as a hook.

### 2. `src/lib/fuzzySearch.ts`

- In `fuzzySearchShops`, call `expandQuery(q)` once and use the expanded string for the Fuse `search()` call and for the substring tier check against `_categoriesAll` / `_keywordsAll` (loop over expansion tokens; original `q` still used for name-tier checks so exact name matches keep priority).
- Numeric phone-only branch untouched.

### 3. `src/hooks/useFuzzySearch.ts`

- No API change. Behaviour improves automatically for Home/Shops consumers.

### 4. `docs/FORGE_RECOMMENDATIONS.md`

- Add a short "Natural-language synonyms (2026-07-08)" note describing the additive layer and how to extend the dictionary.

## some data for synomy map 

# Bakery

```

```

```
cake
birthday cake
pastry
pastries
bread
bun
cookies
biscuit
toast
cupcake
muffin
bakery
bake shop
cream roll
khari
rusk
puff
pizza base
donut
doughnut
sweet bread
```

Marathi / Hinglish

```

```

```
cake
kek
bekari
bakery
bread
bun
pav
khari
toast
pastry
```

---

# Medical Shop

```

```

```
medicine
tablet
capsule
doctor medicine
drug
drugs
pharmacy
chemist
medical
medicine shop
painkiller
paracetamol
crocin
ointment
bandage
first aid
thermometer
syrup
vitamin
injection
```

Hinglish

```

```

```
dawai
davai
medicine
tablet
medical
chemist
pharmacy
```

Marathi

```

```

```
औषध
गोळी
दवाखाना
औषध दुकान
```

---

# Grocery / Kirana

```

```

```
grocery
groceries
kirana
general store
ration
rice
wheat
atta
flour
dal
oil
sugar
salt
tea
coffee
soap
shampoo
detergent
masala
spices
```

Hinglish

```

```

```
kirana
rashan
atta
tel
chini
dal
masala
```

---

# Hardware

```

```

```
cement
paint
pipe
pipes
nut
bolt
screw
hammer
drill
hardware
tool
tools
PVC
tap
plumbing
electric wire
tiles
construction
```

Hinglish

```

```

```
cement
pipe
hardware
rang
paint
tool
```

---

# Mobile Shop

```

```

```
mobile
phone
smartphone
iphone
android
charger
charging cable
usb cable
cover
screen guard
tempered glass
headphone
earphones
bluetooth
sim card
recharge
repair
mobile repair
display
battery
```

Hinglish

```

```

```
mobile
phone
charger
cover
glass
repair
screen
battery
```

---

# Electronics

```

```

```
tv
television
fridge
refrigerator
cooler
washing machine
mixer
grinder
fan
led
ac
air conditioner
electronic
electronics
```

---

# Clothing

```

```

```
shirt
tshirt
jeans
pant
kurta
dress
saree
blouse
kids wear
clothes
garments
fashion
uniform
tailor
```

Hinglish

```

```

```
kapde
shirt
pant
dress
saree
```

---

# Footwear

```

```

```
shoe
shoes
slipper
sandals
chappal
boot
footwear
sports shoes
```

---

# Restaurant

```

```

```
restaurant
hotel
food
meal
lunch
dinner
thali
veg
non veg
breakfast
family restaurant
```

Hinglish

```

```

```
khana
hotel
restaurant
meal
thali
```

---

# Tea Stall

```

```

```
tea
chai
coffee
tapri
tea stall
tea shop
cutting chai
```

---

# Fast Food

```

```

```
pizza
burger
sandwich
fries
roll
momos
pasta
noodles
chaat
vadapav
pav bhaji
```

---

# Sweet Shop

```

```

```
sweet
mithai
laddu
barfi
pedha
jalebi
rasgulla
gulab jamun
kaju katli
```

---

# Stationery

```

```

```
pen
pencil
book
notebook
xerox
photocopy
print
printing
spiral
lamination
school items
```

---

# Salon

```

```

```
hair cut
haircut
salon
beauty parlour
barber
shaving
facial
spa
hair styling
```

---

# Gym

```

```

```
gym
fitness
exercise
workout
bodybuilding
cardio
weight loss
```

---

# Hospital / Clinic

```

```

```
hospital
doctor
clinic
physician
dentist
eye doctor
child specialist
ENT
orthopedic
```

---

# Agriculture

```

```

```
fertilizer
seed
seeds
pesticide
tractor parts
farm
agriculture
crop
```

---

# Electrical

```

```

```
wire
switch
bulb
led
electrician
electrical
socket
MCB
```

---

# Automobile

```

```

```
bike
car
mechanic
garage
tyre
battery
engine oil
puncture
service
```

---

# Gas Agency

```

```

```
gas
LPG
cylinder
bharat gas
hp gas
indane
```

---

# ATM / Bank

```

```

```
atm
cash
withdraw
deposit
bank
loan
passbook
account
```

---

# Courier

```

```

```
courier
parcel
speed post
delivery
post office
shipping
```

---

# Search normalization

Normalize user input before matching:

```

```

```
cake shop
cake store
birthday cake
birthday cakes
cakes
```

↓

```

```

```
cake
```

↓

Lookup

```

```

```
cake → Bakery
```

---

Likewise:

```

```

```
medicine shop
medical store
chemist
pharmacy
```

↓

```

```

```
medical
```

↓

Category

```

```

```
Medical Shop
```

---

# Store this as JSON

A scalable structure is:

```

```

```
{
  "Bakery": ["cake", "pastry", "bread", "bun", "bakery", "khari", "rusk"],
  "Medical": ["medicine", "tablet", "chemist", "pharmacy", "dawai"],
  "Grocery": ["kirana", "grocery", "ration", "atta", "dal", "rice"],
  "Hardware": ["cement", "paint", "pipe", "tool", "hardware"],
  "Mobile Shop": ["mobile", "phone", "charger", "repair", "screen guard"]
}
```

## Senior developer tip

Don't stop at category synonyms. Maintain **three dictionaries**:

1. **Category synonyms** (cake → Bakery, medicine → Medical)  

2. **Brand/Product synonyms** (Crocin → Medical, Asian Paints → Hardware, Amul → Grocery)  

3. **Action synonyms** (repair, buy, recharge, print, photocopy, laminate, order, deliver)  


Combining these gives users a much more natural search experience while remaining fast and essentially free to run

## Out of scope

- No LLM, no edge function, no DB migration.
- No admin UI to edit synonyms (dictionary lives in source; easy to extend).
- MCP `search_shops` tool unchanged.

## Verification

- `bunx tsgo --noEmit` clean.
- Manual: on Home, typing "cake" surfaces bakery shops; "medicine" surfaces medical/pharmacy; "दूध" surfaces dairy.