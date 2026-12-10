# ApnaTown — Review 2 System Design Document (SDD)

> **Project Name:** ApnaTown (Hyperlocal Multi-Town Community, Business, Education, Civic & AI Discovery Platform)  
> **Document Purpose:** Project Review 2 — Architectural & Behavioral Design Specification  
> **Companion Interactive Viewer:** [`docs/review2-diagrams-viewer.html`](./review2-diagrams-viewer.html) (Open in any browser to inspect, zoom, and export crisp SVG/PNG images for PPT/Word reports)  
> **Reference Sources:** [`src/App.tsx`](../src/App.tsx), [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md), [`docs/DATABASE_REFERENCE.md`](./DATABASE_REFERENCE.md), [`docs/WORKFLOWS.md`](./WORKFLOWS.md), [`docs/SAHAYAK_ARCHITECTURE_REPORT.md`](./SAHAYAK_ARCHITECTURE_REPORT.md), [`supabase/master_schema.sql`](../supabase/master_schema.sql)

---

## Table of Contents
1. [System Overview & Design Summary](#system-overview--design-summary)
2. [Diagram 1: Module Hierarchy Diagram](#diagram-1-module-hierarchy-diagram)
3. [Diagram 2: Use Case Diagram](#diagram-2-use-case-diagram)
4. [Diagram 3: Class Diagram (Domain & Service Layer)](#diagram-3-class-diagram-domain--service-layer)
5. [Diagram 4: Entity-Relationship (E-R) Diagram](#diagram-4-entity-relationship-e-r-diagram)
6. [Diagram 5: Activity Diagrams](#diagram-5-activity-diagrams)
   - [5A. Citizen Discovery, Sahyak AI & Engagement Flow](#5a-citizen-discovery-sahyak-ai--engagement-flow)
   - [5B. Guest Auth-Gate, Business Listing/Claim Approval & Civic Admin Flow](#5b-guest-auth-gate-business-listingclaim-approval--civic-admin-flow)
7. [Diagram 6: Sequence Diagrams](#diagram-6-sequence-diagrams)
   - [6A. Sahyak AI RAG Query, Gemini Structured Output & Anti-Hallucination Flow](#6a-sahyak-ai-rag-query-gemini-structured-output--anti-hallucination-flow)
   - [6B. Guest Auth-Gate, Listing Submission, Admin Approval & Multi-Town Civic/Review Flow](#6b-guest-auth-gate-listing-submission-admin-approval--multi-town-civicreview-flow)
8. [Diagram 7: Website Sitemap Diagram](#diagram-7-website-sitemap-diagram)

---

## System Overview & Design Summary

**ApnaTown** is a bilingual (English + Marathi), multi-town hyperlocal platform designed for Tier-3 towns and surrounding villages (such as Muktainagar, Bhusawal, Varangaon, Bodwad, and Maval/Parandwadi). It unifies fragmented town information—local retail shops, mess/tiffin dining menus, PG/student hostels with live bed availability, schools and coaching institutes, MSRTC/PMPML bus schedules, civic outage alerts, and curated hyperlocal news—into a single verified directory powered by **Sahyak**, an AI-assisted search and conversational assistant.

### Key Architectural Highlights
| Layer | Technology / Design Pattern | Core Responsibility |
|---|---|---|
| **Presentation & Client Routing** | React 18.3, TypeScript 5.8, Vite 5.4, React Router DOM, Tailwind + shadcn/ui | Town-prefixed routing (`/:citySlug/*`), bilingual UI (`en`/`mr`), fuzzy search (Fuse.js), responsive multi-vertical views & Admin console |
| **State & Offline Resilience** | TanStack React Query v5 + `localStorage` persister, `AuthContext`, `CityContext`, `I18nContext` | Stale-while-revalidate caching, guest bookmark sync, persistent town/village selection, and graceful offline/demo fallbacks |
| **Backend & Database** | Supabase PostgreSQL (42 tables, 6 views/MVs, RLS policies, Triggers, RPCs) & Storage buckets | Multi-tenant geo scoping (`geo_states` → `geo_districts` → `geo_cities` → `geo_villages`), RBAC (`admin`, `shopkeeper`, `user`), moderation queues |
| **AI & Serverless Edge** | Supabase Deno Edge Functions (`town-assistant`, `scrape-local-news`) + Gemini 2.5 Flash & Java Spring Boot Civic Helpline API | Server-hydrated deterministic RAG with strict JSON schema, anti-hallucination `validIds` verification, RSS news scraping, and standalone civic helpline REST API |

---

## Diagram 1: Module Hierarchy Diagram

The Module Hierarchy Diagram decomposes **ApnaTown** from the top-level platform root into five cohesive functional subsystems and their concrete client/server sub-modules.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart LR
    Root["ApnaTown Hyperlocal Platform"]

    Root --> M1["Module 1: Multi-Town Geo & Localization"]
    Root --> M2["Module 2: Public Discovery Verticals"]
    Root --> M3["Module 3: Citizen Engagement & Submissions"]
    Root --> M4["Module 4: Business Owner & Admin Console"]
    Root --> M5["Module 5: AI & External Integrations"]

    %% Module 1
    M1 --> M1a["[M1.1] Geo Hierarchy Engine (State / District / City / Village)"]
    M1 --> M1b["[M1.2] Location Context & Guard (CityContext, CityPickerModal)"]
    M1 --> M1c["[M1.3] Bilingual I18n Engine (EN / MR + MyMemory & AI Fallback)"]

    %% Module 2
    M2 --> M2a["[M2.1] Home & Omni-Search (HomeSearch + Fuse.js Matcher)"]
    M2 --> M2b["[M2.2] Retail Directory (Shops, Categories, ShopDetail)"]
    M2 --> M2c["[M2.3] Living & Dining (Mess / Daily Menu & PG / Vacancies)"]
    M2 --> M2d["[M2.4] Education Portal (Schools, Notices, Fees, Claims)"]
    M2 --> M2e["[M2.5] Transit & Civic (BusTimetable, Services, LocalNews)"]

    %% Module 3
    M3 --> M3a["[M3.1] Auth & Examiner Access (AuthContext, Guest Intent Gate)"]
    M3 --> M3b["[M3.2] 4-Step Listing Wizard (RequestListingModal, WebP Cropper)"]
    M3 --> M3c["[M3.3] Ownership Claims (ClaimShopModal, ClaimSchoolModal)"]
    M3 --> M3d["[M3.4] Reviews & Bookmarks (ReviewsSection, Upvotes, SavedShops)"]
    M3 --> M3e["[M3.5] Engagement Analytics (shop_engagement, school_engagement)"]

    %% Module 4
    M4 --> M4a["[M4.1] Owner Hub (/my-shop: Shops, Mess, PG, Schools)"]
    M4 --> M4b["[M4.2] Admin Directory & Inbox (Requests & Claims Moderation)"]
    M4 --> M4c["[M4.3] Sections Hub (Bus, Schools, Gov Authorities, News)"]
    M4 --> M4d["[M4.4] 8-Placement Ad Manager (BannerSlot, MarketingAds)"]
    M4 --> M4e["[M4.5] System Tools (CSV/ZIP Backup, Health Audit, Marathi Sync)"]

    %% Module 5
    M5 --> M5a["[M5.1] Sahyak AI Client (TownAssistantDrawer, Voice Input)"]
    M5 --> M5b["[M5.2] town-assistant Edge (Gemini 2.5 Flash + validIds Filter)"]
    M5 --> M5c["[M5.3] Client Deterministic Fallback (Offline/Cooldown RLS Search)"]
    M5 --> M5d["[M5.4] Civic Helpline REST API (Java Spring Boot)"]
    M5 --> M5e["[M5.5] Local News Scraper (scrape-local-news RSS/HTML Edge)"]

    classDef rootNode fill:#ffffff,stroke:#000000,color:#000000,stroke-width:2.5px,font-weight:bold;
    classDef l1Node fill:#ffffff,stroke:#000000,color:#000000,stroke-width:2px,font-weight:bold;
    classDef l2Node fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1px;

    class Root rootNode;
    class M1,M2,M3,M4,M5 l1Node;
    class M1a,M1b,M1c,M2a,M2b,M2c,M2d,M2e,M3a,M3b,M3c,M3d,M3e,M4a,M4b,M4c,M4d,M4e,M5a,M5b,M5c,M5d,M5e l2Node;
```

### Module Breakdown Summary
- **Multi-Town Geo & Localization:** Dynamically scopes every query (`shops`, `mess`, `pg`, `schools`, `bus_timetable`, `local_news`, `authority_announcements`) to the active `city_id` / `village_id` and serves bilingual English/Marathi strings with cache-backed translation fallbacks.
- **Public Discovery Verticals:** Modular views sharing common UI contracts (`PhotoSlider`, `ReviewsSection`, `BannerSlot`, `CallNumberDialog`) while storing specialized attributes in extension tables (`mess_profiles`, `pg_profiles`, `schools`, `authority_*`).
- **Citizen Engagement & Submissions:** Enforces authentication with seamless intent restoration (`?next=...&list-shop=...`) for listing submissions, ownership verification, and ratings/reviews while preserving frictionless anonymous browsing and bookmarking.
- **Owner & Admin Console:** Role-guarded (`/admin/*`, `/my-shop`) dashboards for business moderation, real-time mess menus, PG bed counts, school notices, civic outage broadcasts, and 20-dataset CSV/ZIP backups.
- **AI & External Integrations:** Combines Gemini 2.5 Flash structured RAG (Sahyak), an automated RSS/HTML news scraper, and a standalone Java Spring Boot Civic Helpline REST API (`/api/civic-helplines`, `/api/health`).

---

## Diagram 2: Use Case Diagram

The Use Case Diagram models actor interactions across five external actors—**Guest Visitor**, **Registered Citizen**, **Business / School Owner**, **Administrator**, and **Java API Consumer**—within the `ApnaTown System` boundary.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'clusterBkg': '#ffffff', 'clusterBorder': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart LR
    Guest["Actor: Guest Visitor"]
    Citizen["Actor: Registered Citizen<br/>(role: user)"]
    Owner["Actor: Business / School Owner<br/>(role: shopkeeper)"]
    Admin["Actor: Administrator<br/>(role: admin)"]
    JavaClient["Actor: Java API Consumer<br/>(External Client)"]

    %% Inheritance between human actors
    Citizen -->|"inherits"| Guest
    Owner -->|"inherits"| Citizen

    subgraph System["ApnaTown System"]
        direction TB

        subgraph Discovery["Discovery & AI Assistance"]
            UC1(["UC-01: Select Town / Village"])
            UC2(["UC-02: Omni-Search & Filter Directory"])
            UC3(["UC-03: Browse Shops, Mess, PG & Schools"])
            UC4(["UC-04: View Bus Timetable, News & Civic Alerts"])
            UC5(["UC-05: Call / WhatsApp / Get Directions"])
            UC6(["UC-06: Ask Sahyak AI (Text / Voice)"])
            UC7(["UC-07: Switch Language (EN / MR)"])
        end

        subgraph Engagement["Citizen Actions & Auth"]
            UC8(["UC-08: Sign In / Sign Up / Reset Password"])
            UC9(["UC-09: Bookmark Listings & Sync Guest Saves"])
            UC10(["UC-10: Write Review & Upvote Helpful"])
            UC11(["UC-11: Submit New Business / PG / Mess / School"])
            UC12(["UC-12: Submit Ownership Claim with Proof"])
        end

        subgraph OwnerOps["Owner Management Hub"]
            UC13(["UC-13: Update Today's Mess Menu & Prices"])
            UC14(["UC-14: Update PG Bed Vacancies & Room Rates"])
            UC15(["UC-15: Publish School Notices & Seat Status"])
            UC16(["UC-16: View 30-Day Shop Engagement Stats"])
        end

        subgraph AdminOps["Admin & Governance"]
            UC17(["UC-17: Approve / Reject Listings & Claims"])
            UC18(["UC-18: Broadcast Civic Outage Advisories"])
            UC19(["UC-19: Trigger Local News RSS Scraper"])
            UC20(["UC-20: Configure 8-Placement Banner Ads"])
            UC21(["UC-21: Export/Import Data, Marathi Backfill & System Health"])
        end

        subgraph JavaApiOps["Java Helpline API Integration"]
            UC22(["UC-22: Request Civic Helpline Records"])
            UC23(["UC-23: View Returned JSON Data"])
        end
    end

    %% Guest associations
    Guest --- UC1
    Guest --- UC2
    Guest --- UC3
    Guest --- UC4
    Guest --- UC5
    Guest --- UC6
    Guest --- UC7
    Guest --- UC9

    %% Include & Extend relationships
    UC6 -.->|"&lt;&lt;extend&gt;&gt; no local match"| UC2
    UC10 -.->|"&lt;&lt;include&gt;&gt;"| UC8
    UC11 -.->|"&lt;&lt;include&gt;&gt; preserve intent"| UC8
    UC12 -.->|"&lt;&lt;include&gt;&gt;"| UC8

    %% Citizen associations
    Citizen --- UC8
    Citizen --- UC10
    Citizen --- UC11
    Citizen --- UC12

    %% Owner associations
    Owner --- UC13
    Owner --- UC14
    Owner --- UC15
    Owner --- UC16

    %% Admin associations
    Admin --- UC17
    Admin --- UC18
    Admin --- UC19
    Admin --- UC20
    Admin --- UC21
    Admin --- UC8

    %% Java API Consumer associations (separate from Supabase workflows)
    JavaClient --- UC22
    JavaClient --- UC23

    classDef actor fill:#ffffff,stroke:#000000,color:#000000,stroke-width:2px,font-weight:bold;
    classDef uc fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1px;
    class Guest,Citizen,Owner,Admin,JavaClient actor;
    class UC1,UC2,UC3,UC4,UC5,UC6,UC7,UC8,UC9,UC10,UC11,UC12,UC13,UC14,UC15,UC16,UC17,UC18,UC19,UC20,UC21,UC22,UC23 uc;
```

### Key Use Case Notes
- **Guest Access Guarantee:** Unauthenticated visitors have full read access to Shops, Mess menus, PG vacancies, Schools, Bus timetables, Civic outages, Local News, and Sahyak AI (`UC-01` to `UC-07`), plus local guest bookmarks (`UC-09`).
- **Intent-Preserving Auth Gate:** Triggering protected workflows (`UC-11` List New Business, `UC-12` Claim Ownership, `UC-10` Write Review) redirects guests to `/auth?next=...&list-shop=...` and resumes the exact modal/action post-authentication.
- **Java Helpline API Integration:** `Java API Consumer` connects exclusively to `UC-22: Request Civic Helpline Records` and `UC-23: View Returned JSON Data`, kept separate from the citizen/admin Supabase workflows.

---

## Diagram 3: Class Diagram (Domain & Service Layer)

Since ApnaTown is architected in TypeScript with React contexts, domain repositories, and Supabase Edge handlers, the Class Diagram models the **core domain entities, extension profiles, and service/controller classes** along with their key attributes, methods, and UML relationships.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'classText': '#000000'}}}%%
classDiagram
    direction TB

    class GeoCity {
        +UUID id
        +UUID district_id
        +String slug
        +String name
        +String name_mr
        +String type
        +Float latitude
        +Float longitude
        +Boolean is_active
        +getVillages() GeoVillage[]
    }

    class GeoVillage {
        +UUID id
        +UUID city_id
        +String slug
        +String name
        +String name_mr
        +String pincode
        +Boolean is_active
    }

    class UserAccount {
        +UUID id
        +String email
        +String full_name
        +String phone
        +String locale
        +AppRole[] roles
        +signIn(email, pwd) Session
        +signUp(email, pwd, name) User
        +hasRole(role) Boolean
    }

    class Shop {
        +UUID id
        +String slug
        +String name
        +UUID city_id
        +UUID village_id
        +String phone
        +String whatsapp
        +String area
        +String address
        +String[] photos
        +String[] amenities
        +Boolean is_verified
        +Boolean is_active
        +isOpenNow() Boolean
        +getDetailPath() String
    }

    class Category {
        +UUID id
        +String name
        +String icon
        +Integer sort_order
        +Boolean is_active
    }

    class MessProfile {
        +UUID shop_id
        +MessType mess_type
        +Number monthly_rate
        +Number single_thali_rate
        +Boolean tiffin_delivery
        +String lunch_timing
        +String dinner_timing
        +Boolean sunday_feast
        +saveDailyMenu(menu) MessDailyMenu
    }

    class MessDailyMenu {
        +UUID id
        +UUID shop_id
        +Date menu_date
        +String lunch_text
        +String dinner_text
        +String special_tag
        +String photo_url
    }

    class PGProfile {
        +UUID shop_id
        +PGGender gender
        +String occupancy_target
        +Integer total_beds
        +Integer available_beds
        +Number deposit_amount
        +JSON sharing_rates
        +Boolean food_included
        +updateVacancies(beds) void
    }

    class School {
        +UUID id
        +String slug
        +String name
        +String school_type
        +String[] mediums
        +String board
        +String admission_status
        +Number annual_fee_min
        +Number annual_fee_max
        +Integer available_seats
        +Boolean is_claimed
        +publishNotice(notice) SchoolNotice
    }

    class SchoolNotice {
        +UUID id
        +UUID school_id
        +String title
        +String body
        +String category
        +Boolean is_pinned
        +Timestamp expires_at
    }

    class BusRoute {
        +UUID id
        +UUID city_id
        +String destination
        +String depot
        +String[] departure_times
        +String[] via_stops
        +String bus_type
        +getNextDeparture(now) String
    }

    class AuthorityAnnouncement {
        +UUID id
        +UUID org_id
        +UUID department_id
        +UUID city_id
        +String title
        +String category
        +String priority
        +String status
        +Timestamp start_time
        +Timestamp end_time
    }

    class LocalNewsItem {
        +UUID id
        +UUID city_id
        +String title
        +String summary
        +String category
        +String source_name
        +Timestamp published_at
        +Boolean is_pinned
    }

    class ListingRequest {
        +UUID id
        +RequestEntityType entity_type
        +String name
        +String phone
        +JSON meta
        +String[] photos
        +RequestStatus status
        +UUID submitter_user_id
        +approveAndPublish() void
        +reject(notes) void
    }

    class OwnershipClaim {
        +UUID id
        +UUID user_id
        +UUID shop_id
        +UUID school_id
        +String proof_type
        +String proof_image_path
        +String status
        +approveClaim() void
    }

    class Review {
        +UUID id
        +UUID user_id
        +Integer rating
        +String body
        +Integer helpful_count
        +toggleHelpful(userId) void
    }

    class Banner {
        +UUID id
        +String title
        +String placement
        +String target_level
        +UUID target_city_id
        +String image_url
        +String target_url
        +Integer view_count
        +Integer click_count
        +trackImpression() void
        +trackClick() void
    }

    class TownAssistantService {
        -Timestamp edgeFailedAt
        -Number EDGE_COOLDOWN_MS
        +askTownAssistant(params) AssistantResponsePayload
        +runLocalClientFallback(params) AssistantResponsePayload
        +validateGroundTruth(cards, validIds) Recommendation[]
    }

    class CivicHelplineController {
        -CivicHelplineService helplineService
        +health() Map~String, Object~
        +listHelplines(city, category, query) CivicHelplineResponse
        +getHelplineById(id) ResponseEntity~CivicHelpline~
    }

    class CivicHelplineService {
        -List~CivicHelpline~ DIRECTORY
        +findHelplines(city, category, query) List~CivicHelpline~
        +findById(id) Optional~CivicHelpline~
    }

    class CivicHelplineResponse {
        +String service
        +String version
        +String city
        +int count
        +Instant generatedAt
        +List~CivicHelpline~ helplines
    }

    class CivicHelpline {
        +String id
        +String citySlug
        +String category
        +String departmentName
        +String helplineNumber
        +String emergencyNumber
        +boolean is24x7
    }

    %% Relationships
    GeoCity "1" *-- "0..*" GeoVillage : contains
    GeoCity "1" --> "0..*" Shop : scopes
    GeoCity "1" --> "0..*" School : scopes
    GeoCity "1" --> "0..*" BusRoute : schedules
    GeoCity "1" --> "0..*" AuthorityAnnouncement : broadcasts
    GeoCity "1" --> "0..*" LocalNewsItem : aggregates

    Shop "0..*" -- "1..*" Category : categorized via shop_categories
    Shop "1" *-- "0..1" MessProfile : extends
    MessProfile "1" *-- "0..*" MessDailyMenu : publishes
    Shop "1" *-- "0..1" PGProfile : extends

    School "1" *-- "0..*" SchoolNotice : issues
    Shop "1" *-- "0..*" Review : receives
    School "1" *-- "0..*" Review : receives

    UserAccount "1" --> "0..*" ListingRequest : submits
    UserAccount "1" --> "0..*" OwnershipClaim : files
    UserAccount "1" --> "0..*" Review : writes
    UserAccount "1" ..> "0..*" Shop : owns via shop_owners
    UserAccount "1" ..> "0..*" School : owns via school_owners

    ListingRequest ..> Shop : provisions on approval
    ListingRequest ..> School : provisions on approval
    OwnershipClaim ..> Shop : verifies owner
    OwnershipClaim ..> School : verifies principal

    TownAssistantService ..> Shop : queries
    TownAssistantService ..> School : queries
    TownAssistantService ..> BusRoute : queries
    TownAssistantService ..> AuthorityAnnouncement : queries
    TownAssistantService ..> LocalNewsItem : queries
    CivicHelplineController "1" --> "1" CivicHelplineService : delegates
    CivicHelplineController "1" ..> "1" CivicHelplineResponse : returns JSON
    CivicHelplineResponse "1" *-- "0..*" CivicHelpline : contains
    CivicHelplineService "1" o-- "1..*" CivicHelpline : serves
    Banner --> GeoCity : targets
```

---

## Diagram 4: Entity-Relationship (E-R) Diagram

Following the core domain scope (**25 key relational tables** out of the 42 total database tables in `supabase/master_schema.sql` & `docs/DATABASE_REFERENCE.md`), this E-R diagram shows primary keys (`PK`), foreign keys (`FK`), unique keys (`UK`), core attributes, and exact cardinality relationships.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'attributeBackgroundColorOdd': '#ffffff', 'attributeBackgroundColorEven': '#ffffff'}}}%%
erDiagram
    GEO_STATES {
        uuid id PK
        text code UK
        text name
        text name_mr
        boolean is_active
    }

    GEO_DISTRICTS {
        uuid id PK
        uuid state_id FK
        text slug
        text name
        text name_mr
    }

    GEO_CITIES {
        uuid id PK
        uuid district_id FK
        text slug UK
        text name
        text type
        float latitude
        float longitude
    }

    GEO_VILLAGES {
        uuid id PK
        uuid city_id FK
        text slug
        text name
        text pincode
    }

    PROFILES {
        uuid id PK
        text full_name UK
        text email
        text phone
        text locale
        uuid city_id FK
        uuid village_id FK
    }

    USER_ROLES {
        uuid id PK
        uuid user_id FK
        app_role role
    }

    CATEGORIES {
        uuid id PK
        text name
        text icon
        int sort_order
        boolean is_active
    }

    SHOPS {
        uuid id PK
        text slug UK
        text name
        uuid city_id FK
        uuid village_id FK
        text phone
        text area
        text[] photos
        text[] amenities
        boolean is_verified
        boolean is_active
    }

    SHOP_CATEGORIES {
        uuid id PK
        uuid shop_id FK
        uuid category_id FK
    }

    MESS_PROFILES {
        uuid shop_id PK,FK
        text mess_type
        int monthly_rate
        int single_thali_rate
        boolean tiffin_delivery
        text lunch_timing
        text dinner_timing
    }

    MESS_DAILY_MENUS {
        uuid id PK
        uuid shop_id FK
        date menu_date
        text lunch_text
        text dinner_text
        text special_tag
    }

    PG_PROFILES {
        uuid shop_id PK,FK
        text gender
        text occupancy_target
        int total_beds
        int available_beds
        int deposit_amount
        jsonb sharing_rates
    }

    SCHOOLS {
        uuid id PK
        text slug UK
        text name
        uuid city_id FK
        uuid village_id FK
        text school_type
        text admission_status
        int annual_fee_min
        boolean is_claimed
    }

    SCHOOL_NOTICES {
        uuid id PK
        uuid school_id FK
        text title
        text category
        boolean is_pinned
        timestamptz expires_at
    }

    BUS_TIMETABLE {
        uuid id PK
        uuid city_id FK
        text destination
        text depot
        text[] departure_times
        text[] via_stops
        text bus_type
    }

    AUTHORITY_ORGANIZATIONS {
        uuid id PK
        uuid city_id FK
        uuid[] department_ids
        text name
        text helpline_phone
        text emergency_phone
    }

    AUTHORITY_ANNOUNCEMENTS {
        uuid id PK
        uuid org_id FK
        uuid department_id FK
        uuid city_id FK
        text title
        text category
        text priority
        text status
    }

    LOCAL_NEWS {
        uuid id PK
        uuid city_id FK
        uuid source_id FK
        text title
        text category
        text source_url
        timestamptz published_at
    }

    SHOP_REQUESTS {
        uuid id PK
        text entity_type
        text name
        uuid city_id FK
        uuid submitter_user_id FK
        jsonb meta
        text status
    }

    SHOP_CLAIMS {
        uuid id PK
        uuid shop_id FK
        uuid user_id FK
        text proof_type
        text proof_image_path
        text status
    }

    SHOP_OWNERS {
        uuid id PK
        uuid shop_id FK
        uuid user_id FK
    }

    SHOP_REVIEWS {
        uuid id PK
        uuid shop_id FK
        uuid user_id FK
        smallint rating
        text body
        int helpful_count
    }

    SHOP_BOOKMARKS {
        uuid id PK
        uuid user_id FK
        uuid shop_id FK
    }

    SHOP_ENGAGEMENT {
        uuid id PK
        uuid shop_id FK
        text event_type
        timestamptz created_at
    }

    BANNERS {
        uuid id PK
        uuid target_city_id FK
        text target_level
        text placement
        text image_url
        int view_count
        int click_count
    }

    %% Geographic hierarchy
    GEO_STATES ||--o{ GEO_DISTRICTS : "has"
    GEO_DISTRICTS ||--o{ GEO_CITIES : "contains"
    GEO_CITIES ||--o{ GEO_VILLAGES : "includes"

    %% Users & Ownership
    PROFILES ||--o{ USER_ROLES : "assigned"
    PROFILES ||--o{ SHOP_OWNERS : "owns"
    PROFILES ||--o{ SHOP_CLAIMS : "submits"
    PROFILES ||--o{ SHOP_REQUESTS : "requests"
    PROFILES ||--o{ SHOP_REVIEWS : "writes"
    PROFILES ||--o{ SHOP_BOOKMARKS : "saves"

    %% Shops & Vertical Extensions
    GEO_CITIES ||--o{ SHOPS : "hosts"
    GEO_VILLAGES ||--o{ SHOPS : "locates"
    SHOPS ||--o{ SHOP_CATEGORIES : "mapped"
    CATEGORIES ||--o{ SHOP_CATEGORIES : "tags"
    SHOPS ||--o| MESS_PROFILES : "specializes_as"
    MESS_PROFILES ||--o{ MESS_DAILY_MENUS : "publishes"
    SHOPS ||--o| PG_PROFILES : "specializes_as"
    SHOPS ||--o{ SHOP_OWNERS : "managed_by"
    SHOPS ||--o{ SHOP_CLAIMS : "claimed_via"
    SHOPS ||--o{ SHOP_REVIEWS : "rated_by"
    SHOPS ||--o{ SHOP_BOOKMARKS : "bookmarked_in"
    SHOPS ||--o{ SHOP_ENGAGEMENT : "tracks"

    %% Education, Transit, Civic, News & Ads
    GEO_CITIES ||--o{ SCHOOLS : "hosts"
    SCHOOLS ||--o{ SCHOOL_NOTICES : "publishes"
    GEO_CITIES ||--o{ BUS_TIMETABLE : "operates"
    GEO_CITIES ||--o{ AUTHORITY_ORGANIZATIONS : "governs"
    AUTHORITY_ORGANIZATIONS ||--o{ AUTHORITY_ANNOUNCEMENTS : "issues"
    GEO_CITIES ||--o{ LOCAL_NEWS : "publishes"
    GEO_CITIES ||--o{ BANNERS : "targets"
```

---

## Diagram 5: Activity Diagrams

Because ApnaTown serves both **citizen-facing AI/directory discovery** and **multi-actor governance workflows** (Guest Auth-Gate listing submission, ownership claims, civic broadcasts, and ad/news automation), the Activity logic is presented in two clean diagrams.

### 5A. Citizen Discovery, Sahyak AI & Engagement Flow

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    Start((Start)) --> Land["Visit ApnaTown Root '/' or '/:citySlug'"]
    Land --> CheckGeo{"City selected in<br/>URL or localStorage?"}
    CheckGeo -->|No| DefaultCity["Redirect to default town '/muktainagar'"]
    CheckGeo -->|Yes| LoadCity["Load Town Context, Categories & Banner Slots"]
    DefaultCity --> LoadCity

    LoadCity --> ChooseAction{"Citizen Action"}

    %% Branch 1: Browse & Search
    ChooseAction -->|Browse / Search| SearchInput["Enter Query in HomeSearch or Pick Vertical<br/>(Shops / Mess / PG / Schools / Bus / Services / News)"]
    SearchInput --> LocalMatch{"Fuzzy Match Found<br/>(Fuse.js + Daily Menu Check)?"}
    LocalMatch -->|Yes| ViewList["Display Filtered Cards & Demo/Verified Badges"]
    LocalMatch -->|No| TriggerAI["Click 'Ask Sahyak AI' Fallback"]

    %% Branch 2: Sahyak AI
    ChooseAction -->|Open Sahyak FAB / 20s Nudge| TriggerAI
    TriggerAI --> VoiceOrText["Capture Text or Voice (mr-IN / en-IN)"]
    VoiceOrText --> CircuitCheck{"AI Enabled &<br/>Circuit Breaker OK?"}
    CircuitCheck -->|Yes| CallEdge["Invoke 'town-assistant' Edge Function<br/>(Hydrate 10 Tables -> Gemini 2.5 Flash)"]
    CallEdge --> EdgeOK{"Edge + Gemini<br/>Response Valid?"}
    EdgeOK -->|Yes| ValidFilter["Filter Recommendations against validIds<br/>& Re-hydrate Authoritative Phone/Slug"]
    CircuitCheck -->|No / Cooldown| ClientFallback["Run Local Deterministic Client Fallback<br/>(RLS Queries + Depot Seeds)"]
    EdgeOK -->|No / Timeout| ClientFallback
    ValidFilter --> RenderAI["Render Bilingual Reply + Entity Cards + Follow-ups"]
    ClientFallback --> RenderAI

    RenderAI --> SelectEntity["Select Entity Card"]
    ViewList --> SelectEntity

    SelectEntity --> OpenDetail["Open Detail Page<br/>(ShopDetail / MessDetail / PGDetail / SchoolDetail)"]
    OpenDetail --> PostAction{"Follow-up Action"}

    PostAction -->|Call / WhatsApp / Maps| LogEngage["Log Event to 'shop_engagement'<br/>(Desktop: CallNumberDialog / Mobile: tel:)"]
    PostAction -->|Bookmark| CheckBookmarkAuth{"Signed In?"}
    CheckBookmarkAuth -->|No| SaveLocal["Save to Guest localStorage Bookmarks"]
    CheckBookmarkAuth -->|Yes| SaveDB["Upsert into 'shop_bookmarks'"]

    PostAction -->|Write Review| CheckRevAuth{"Signed In?"}
    CheckRevAuth -->|No| PromptAuth["Redirect to /auth?next=..."]
    CheckRevAuth -->|Yes| PostReview["Submit Rating & Review to 'shop_reviews'"]

    LogEngage --> EndNode(((End)))
    SaveLocal --> EndNode
    SaveDB --> EndNode
    PromptAuth --> EndNode
    PostReview --> EndNode
```

### 5B. Guest Auth-Gate, Business Listing/Claim Approval & Civic Admin Flow

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart TD
    StartB((Start)) --> EntryChoice{"Actor Flow"}

    %% Guest / Citizen Submission
    EntryChoice -->|Citizen Clicks 'List New Business' or 'Claim'| AuthCheck{"User<br/>Authenticated?"}
    AuthCheck -->|No| AuthGate["Show Toast Notification & Redirect to<br/>'/auth?next=currentPath&list-shop=entityType'"]
    AuthGate --> UserLogin["User Signs In / Signs Up"]
    UserLogin --> AutoResume["Restore Previous Route & Auto-Open Listing Modal"]
    AuthCheck -->|Yes| OpenForm

    AutoResume --> OpenForm{"Listing or<br/>Ownership Claim?"}

    OpenForm -->|New Listing| Wizard["4-Step RequestListingModal<br/>(Entity Type -> Geo Pin -> Photos -> Meta)"]
    Wizard --> CropUpload["Crop & Compress <=5 WebP Images<br/>Upload to 'request-images' Bucket"]
    CropUpload --> InsertReq["Insert Row in 'shop_requests'<br/>(status = 'pending')"]

    OpenForm -->|Claim Existing| ClaimForm["Fill Proof Type & Contact Phone<br/>Upload Proof to 'claim-proofs'"]
    ClaimForm --> InsertClaim["Insert Row in 'shop_claims' / 'school_claims'<br/>(status = 'pending')"]

    InsertReq --> AdminQueue["Admin Opens '/admin/directory/inbox'"]
    InsertClaim --> AdminQueue

    %% Admin Branch
    EntryChoice -->|Admin Console Action| AdminTask{"Admin Operation"}
    AdminTask -->|Moderation Inbox| AdminQueue
    AdminTask -->|Civic Outage Broadcast| Outage["Create Advisory in 'authority_announcements'<br/>+ Scope Affected Villages"]
    AdminTask -->|News Aggregation| ScrapeNews["Invoke 'scrape-local-news' Edge Function<br/>(Parse RSS/HTML -> Upsert 'local_news')"]
    AdminTask -->|Marketing Ads| ManageAds["Configure Banner in 'banners'<br/>(8 Placements + District/City Target)"]

    AdminQueue --> AdminDecision{"Approve<br/>Submission?"}
    AdminDecision -->|Reject| MarkReject["Update status = 'rejected' with admin_notes"]
    AdminDecision -->|Approve| PublishEntity["Create Live Record in 'shops'/'schools'<br/>+ 'mess_profiles'/'pg_profiles'<br/>Move Images to Public Bucket & Grant 'shopkeeper'"]

    PublishEntity --> LiveDirectory["Entity Live in Public Directory & Sahyak AI"]
    Outage --> LiveDirectory
    ScrapeNews --> LiveDirectory
    ManageAds --> LiveDirectory
    MarkReject --> EndB(((End)))
    LiveDirectory --> EndB
```

---

## Diagram 6: Sequence Diagrams

### 6A. Sahyak AI RAG Query, Gemini Structured Output & Anti-Hallucination Flow

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'actorBkg': '#ffffff', 'actorBorder': '#000000', 'actorTextColor': '#000000', 'signalColor': '#000000', 'signalTextColor': '#000000', 'labelBoxBkgColor': '#ffffff', 'labelBoxBorderColor': '#000000', 'labelTextColor': '#000000', 'loopTextColor': '#000000', 'noteBkgColor': '#ffffff', 'noteBorderColor': '#000000', 'noteTextColor': '#000000', 'activationBkgColor': '#ffffff', 'activationBorderColor': '#000000'}}}%%
sequenceDiagram
    autonumber
    actor Citizen
    participant Drawer as TownAssistantDrawer (UI)
    participant Service as assistantService.ts
    participant Edge as town-assistant (Deno Edge)
    participant PG as PostgreSQL (Supabase)
    participant AI as Gemini 2.5 Flash (AI Gateway)

    Citizen->>Drawer: Enter query (EN/MR/Hinglish) or Voice mic
    Drawer->>Service: askTownAssistant(query, cityId, villageId, history[0..6])

    alt AI Disabled OR within 60s Circuit Breaker Cooldown
        Service->>PG: Run RLS-bound domain fallback queries
        PG-->>Service: Matching local rows + Parandwadi/Bus seeds
        Service-->>Drawer: AssistantResponsePayload (mode = "local-fallback")
    else Edge Function Available
        Service->>Edge: supabase.functions.invoke("town-assistant", body)
        Edge->>Edge: Validate UUID cityId, truncate query (<=400 chars)

        par Two-Wave Parallel DB Hydration
            Edge->>PG: Query shops_with_claim, mess_profiles, mess_daily_menus, pg_profiles
            Edge->>PG: Query schools, school_notices, bus_timetable, authority_announcements, local_news
        end
        PG-->>Edge: Live city-scoped records (validIds Set built)

        Edge->>Edge: Join in-memory, boost village matches, slice compactContext
        Edge->>AI: generateChatCompletion(google/gemini-2.5-flash, strict json_schema)

        alt AI Gateway Success
            AI-->>Edge: Structured JSON (replyText, recommendations[], followUpSuggestions[])
            Edge->>Edge: Anti-Hallucination Gate: filter by validIds, cap 5, overwrite phone/slug/url from DB maps
            Edge-->>Service: AssistantResponsePayload (mode = "gemini")
        else Missing API Key OR AI Gateway Error
            Edge->>Edge: buildLocalFallbackResponse() using hydrated DB context
            Edge-->>Service: AssistantResponsePayload (mode = "local-fallback")
        end

        Service->>Service: normalizeAssistantPayload()
        Service-->>Drawer: Return validated payload
    end

    Drawer-->>Citizen: Render reply, verified cards (Call/Nav), and follow-up chips
    Citizen->>Drawer: Click recommendation card
    Drawer->>Drawer: Navigate to /:citySlug/{mess|pg|shop|schools}/:slugOrId
```

### 6B. Guest Auth-Gate, Listing Submission, Admin Approval & Multi-Town Civic/Review Flow

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'actorBkg': '#ffffff', 'actorBorder': '#000000', 'actorTextColor': '#000000', 'signalColor': '#000000', 'signalTextColor': '#000000', 'labelBoxBkgColor': '#ffffff', 'labelBoxBorderColor': '#000000', 'labelTextColor': '#000000', 'loopTextColor': '#000000', 'noteBkgColor': '#ffffff', 'noteBorderColor': '#000000', 'noteTextColor': '#000000', 'activationBkgColor': '#ffffff', 'activationBorderColor': '#000000'}}}%%
sequenceDiagram
    autonumber
    actor User as Guest / Citizen
    participant Host as ListShopModalHost
    participant Auth as Auth Page (/auth)
    participant Storage as Supabase Storage & DB
    actor Admin as Administrator (/admin)
    participant Portal as Public Directory & Detail UI

    %% 1. Guest Auth-Gate & Listing Submission
    User->>Host: Click "List New Business" (e.g., entityType = "pg")
    alt User is Guest (unauthenticated)
        Host-->>User: Show Toast ("Sign in/up required to list business")
        Host->>Auth: Navigate /auth?next=/muktainagar/pg&list-shop=pg
        User->>Auth: Complete Sign In / Sign Up (or Examiner Mode)
        Auth-->>Host: Redirect to /muktainagar/pg?list-shop=pg
        Host->>Host: Auto-open RequestListingModal (pre-select "pg")
    end

    User->>Host: Fill 4-step wizard + crop up to 5 WebP photos
    Host->>Storage: Upload compressed photos to "request-images" bucket
    Storage-->>Host: Public/signed photo URLs
    Host->>Storage: INSERT into shop_requests (status = "pending", meta JSONB)
    Storage-->>Host: 201 Created

    %% 2. Admin Moderation & Publish
    Admin->>Storage: Open /admin/directory/inbox -> fetch pending shop_requests
    Storage-->>Admin: Render request queue with duplicate-phone check
    Admin->>Storage: Click "Approve & Publish"
    Storage->>Storage: INSERT shops + pg_profiles (or mess_profiles/schools)
    Storage->>Storage: Copy photos to "shop-images" + assign shopkeeper role
    Storage-->>Admin: Request status updated to "approved"

    %% 3. Citizen Discovery, Civic Alerts, Banners & Reviews
    User->>Portal: Select Town/Village via CityPickerModal -> open /:citySlug/pg
    Portal->>Storage: Query active shops, banners (8 placements), & authority_announcements
    Storage-->>Portal: Return town-scoped listings, targeted ads & active water/power outages
    User->>Portal: Tap Call / WhatsApp -> INSERT into shop_engagement
    User->>Portal: Submit Rating & Review -> INSERT into shop_reviews
    Portal-->>User: Display updated rating summary & civic alert banner
```

---

## Diagram 7: Website Sitemap Diagram

Directly derived from [`src/App.tsx`](../src/App.tsx) and [`src/components/admin/layout/adminNav.ts`](../src/components/admin/layout/adminNav.ts), this Sitemap shows all public town-scoped routes, account/owner pages, nested admin console routes, global overlays, and legacy redirects.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'fontSize': '22px', 'fontFamily': 'Arial, Helvetica, sans-serif', 'background': '#ffffff', 'primaryColor': '#ffffff', 'primaryTextColor': '#000000', 'primaryBorderColor': '#000000', 'lineColor': '#000000', 'secondaryColor': '#ffffff', 'tertiaryColor': '#ffffff', 'clusterBkg': '#ffffff', 'clusterBorder': '#000000', 'edgeLabelBackground': '#ffffff'}}}%%
flowchart LR
    Root["/ (RootCityRedirect -> /:citySlug)"]

    Root --> Home["/:citySlug (Home Discovery)"]
    Root --> AuthScope["Account & Owner Routes"]
    Root --> AdminScope["/admin/* (Admin Console)"]
    Root --> LegacyScope["Legacy Redirects & Error Routes"]

    subgraph PublicPortal["Town-Scoped Public Portal (CityRouteGuard)"]
        Home --> ShopsDir["/:citySlug/shops"]
        ShopsDir --> ShopDet["/:citySlug/shop/:id"]
        Home --> ShopCat["/:citySlug/category/:id"] --> ShopsDir

        Home --> MessDir["/:citySlug/mess"] --> MessDet["/:citySlug/mess/:id"]
        Home --> PGDir["/:citySlug/pg"] --> PGDet["/:citySlug/pg/:id"]
        Home --> SchDir["/:citySlug/schools"] --> SchDet["/:citySlug/schools/:id"]

        Home --> Bus["/:citySlug/bus-timetable"]
        Home --> Services["/:citySlug/services"]
        Home --> News["/:citySlug/news"]
        Home --> Soon["/:citySlug/sections/:key"]
    end

    subgraph UserHub["Citizen Account, Bookmarks & Owner Hub"]
        AuthScope --> AuthPage["/auth (Sign In / Sign Up / Examiner Mode)"]
        AuthScope --> ResetPwd["/reset-password"]
        AuthScope --> Saved["/saved-shops (Bookmarks)"]
        AuthScope --> MyShop["/my-shop (Owner Hub)"]
        AuthScope --> MyInst["/my-institute (Institute Hub Alias)"]
        AuthScope --> AdminLogin["/admin/login -> /auth"]
    end

    subgraph AdminConsole["Admin Console (ProtectedRoute: admin)"]
        AdminScope --> AdmOver["/admin/overview"]
        AdminScope --> AdmDir["/admin/directory/{shops,mess,pg,categories,inbox}"]
        AdminScope --> AdmSec["/admin/sections/{bus,schools,gov,news,soon}"]
        AdminScope --> AdmMkt["/admin/marketing/ads"]
        AdminScope --> AdmIns["/admin/insights/analytics"]
        AdminScope --> AdmSys["/admin/system/{data,quality,marathi}"]
    end

    subgraph LegacyOverlays["Legacy Redirects, Errors & Global Hosts"]
        LegacyScope --> Leg["/shops, /mess, /pg, /schools, /bus-timetable, /services, /news -> /:citySlug/..."]
        LegacyScope --> Err["/error/:code & * (404 NotFound)"]
        Home -.-> Overlays["Global Overlays: TownAssistantDrawer | ListShopModalHost | CallNumberDialog"]
    end

    classDef root fill:#ffffff,stroke:#000000,color:#000000,stroke-width:2.5px,font-weight:bold;
    classDef pub fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1.2px;
    classDef usr fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1.2px;
    classDef adm fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1.8px,font-weight:bold;
    classDef leg fill:#ffffff,stroke:#000000,color:#000000,stroke-width:1px,stroke-dasharray: 4 3;

    class Root root;
    class Home,ShopsDir,ShopCat,ShopDet,MessDir,MessDet,PGDir,PGDet,SchDir,SchDet,Bus,Services,News,Soon pub;
    class AuthPage,ResetPwd,Saved,MyShop,MyInst,AdminLogin usr;
    class AdmOver,AdmDir,AdmSec,AdmMkt,AdmIns,AdmSys adm;
    class Leg,Err,Overlays leg;
```

---

## Review 2 Quick Checklist (For Evaluators)
| # | Required Diagram | Covered Section | Primary Source Files Verified |
|---|---|---|---|
| 1 | Module Hierarchy Diagram | Section 2 | `src/lib/*`, `src/pages/*`, `supabase/functions/*` |
| 2 | Use Case Diagram | Section 3 | `src/hooks/useAuth.tsx`, `src/pages/admin/*`, `civic-helpline-api/` |
| 3 | Class Diagram | Section 4 | `livingTypes.ts`, `schoolsRepo.ts`, `authorityTypes.ts`, `geo/types.ts`, `assistantService.ts` |
| 4 | E-R Diagram | Section 5 | `docs/DATABASE_REFERENCE.md`, `supabase/master_schema.sql` |
| 5 | Activity Diagram (5A & 5B) | Section 6 | `docs/WORKFLOWS.md`, `ListShopModalHost.tsx`, `TownAssistantDrawer.tsx` |
| 6 | Sequence Diagram (6A & 6B) | Section 7 | `town-assistant/index.ts`, `docs/SAHAYAK_ARCHITECTURE_REPORT.md`, `RequestsTab.tsx` |
| 7 | Website Sitemap Diagram | Section 8 | `src/App.tsx`, `src/components/admin/layout/adminNav.ts` |
