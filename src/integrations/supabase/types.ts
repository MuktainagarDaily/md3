export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      banners: {
        Row: {
          active: boolean
          created_at: string
          id: string
          image_url: string | null
          link: string | null
          sort: number
          subtitle: string | null
          title: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          image_url?: string | null
          link?: string | null
          sort?: number
          subtitle?: string | null
          title: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          image_url?: string | null
          link?: string | null
          sort?: number
          subtitle?: string | null
          title?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          id: string
          logo_url: string | null
          name: string
          slug: string
          sort: number
        }
        Insert: {
          id?: string
          logo_url?: string | null
          name: string
          slug: string
          sort?: number
        }
        Update: {
          id?: string
          logo_url?: string | null
          name?: string
          slug?: string
          sort?: number
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          sort: number
          type: Database["public"]["Enums"]["category_type"]
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          sort?: number
          type: Database["public"]["Enums"]["category_type"]
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          sort?: number
          type?: Database["public"]["Enums"]["category_type"]
        }
        Relationships: []
      }
      enquiries: {
        Row: {
          created_at: string
          email: string | null
          id: string
          message: string | null
          name: string
          phone: string
          product_id: string | null
          service_slug: string | null
          source: Database["public"]["Enums"]["enquiry_source"]
          status: Database["public"]["Enums"]["enquiry_status"]
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name: string
          phone: string
          product_id?: string | null
          service_slug?: string | null
          source?: Database["public"]["Enums"]["enquiry_source"]
          status?: Database["public"]["Enums"]["enquiry_status"]
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string | null
          name?: string
          phone?: string
          product_id?: string | null
          service_slug?: string | null
          source?: Database["public"]["Enums"]["enquiry_source"]
          status?: Database["public"]["Enums"]["enquiry_status"]
        }
        Relationships: [
          {
            foreignKeyName: "enquiries_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      festival_themes: {
        Row: {
          accent_color: string
          active: boolean
          banner_image_url: string | null
          banner_text: string | null
          bg_gradient: string | null
          created_at: string
          ends_at: string | null
          id: string
          key: string
          name: string
          sort: number
          starts_at: string | null
          updated_at: string
        }
        Insert: {
          accent_color: string
          active?: boolean
          banner_image_url?: string | null
          banner_text?: string | null
          bg_gradient?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          key: string
          name: string
          sort?: number
          starts_at?: string | null
          updated_at?: string
        }
        Update: {
          accent_color?: string
          active?: boolean
          banner_image_url?: string | null
          banner_text?: string | null
          bg_gradient?: string | null
          created_at?: string
          ends_at?: string | null
          id?: string
          key?: string
          name?: string
          sort?: number
          starts_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      gallery_images: {
        Row: {
          caption: string | null
          category: string | null
          created_at: string
          id: string
          published: boolean
          sort: number
          url: string
        }
        Insert: {
          caption?: string | null
          category?: string | null
          created_at?: string
          id?: string
          published?: boolean
          sort?: number
          url: string
        }
        Update: {
          caption?: string | null
          category?: string | null
          created_at?: string
          id?: string
          published?: boolean
          sort?: number
          url?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          badge: string | null
          created_at: string
          cta_label: string | null
          description: string | null
          ends_at: string | null
          id: string
          image_url: string | null
          link: string | null
          published: boolean
          sort: number
          starts_at: string | null
          subtitle: string | null
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          badge?: string | null
          created_at?: string
          cta_label?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          link?: string | null
          published?: boolean
          sort?: number
          starts_at?: string | null
          subtitle?: string | null
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          badge?: string | null
          created_at?: string
          cta_label?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          link?: string | null
          published?: boolean
          sort?: number
          starts_at?: string | null
          subtitle?: string | null
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          badges: string[]
          brand_id: string | null
          category_id: string | null
          created_at: string
          description: string | null
          featured: boolean
          id: string
          images: string[]
          in_stock: boolean
          mrp: number | null
          name: string
          price: number | null
          published: boolean
          ram_gb: number | null
          slug: string
          sort: number
          specs: Json
          storage_gb: number | null
          type: Database["public"]["Enums"]["product_type"]
          updated_at: string
        }
        Insert: {
          badges?: string[]
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          images?: string[]
          in_stock?: boolean
          mrp?: number | null
          name: string
          price?: number | null
          published?: boolean
          ram_gb?: number | null
          slug: string
          sort?: number
          specs?: Json
          storage_gb?: number | null
          type: Database["public"]["Enums"]["product_type"]
          updated_at?: string
        }
        Update: {
          badges?: string[]
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          images?: string[]
          in_stock?: boolean
          mrp?: number | null
          name?: string
          price?: number | null
          published?: boolean
          ram_gb?: number | null
          slug?: string
          sort?: number
          specs?: Json
          storage_gb?: number | null
          type?: Database["public"]["Enums"]["product_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      promo_videos: {
        Row: {
          active: boolean
          created_at: string
          id: string
          placement: string | null
          poster_url: string | null
          sort: number
          title: string
          video_url: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          placement?: string | null
          poster_url?: string | null
          sort?: number
          title: string
          video_url: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          placement?: string | null
          poster_url?: string | null
          sort?: number
          title?: string
          video_url?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          created_at: string
          cta_label: string | null
          description: string | null
          icon: string | null
          id: string
          image_url: string | null
          published: boolean
          slug: string
          sort: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          cta_label?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          image_url?: string | null
          published?: boolean
          slug: string
          sort?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          cta_label?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          image_url?: string | null
          published?: boolean
          slug?: string
          sort?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          active_theme_key: string | null
          address: string | null
          announcement: string | null
          announcement_active: boolean
          business_name: string
          email: string | null
          favicon_url: string | null
          hours: Json
          id: number
          logo_url: string | null
          map_embed: string | null
          og_image_url: string | null
          phone: string | null
          seo_description: string | null
          seo_title: string | null
          tagline: string | null
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          active_theme_key?: string | null
          address?: string | null
          announcement?: string | null
          announcement_active?: boolean
          business_name?: string
          email?: string | null
          favicon_url?: string | null
          hours?: Json
          id?: number
          logo_url?: string | null
          map_embed?: string | null
          og_image_url?: string | null
          phone?: string | null
          seo_description?: string | null
          seo_title?: string | null
          tagline?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          active_theme_key?: string | null
          address?: string | null
          announcement?: string | null
          announcement_active?: boolean
          business_name?: string
          email?: string | null
          favicon_url?: string | null
          hours?: Json
          id?: number
          logo_url?: string | null
          map_embed?: string | null
          og_image_url?: string | null
          phone?: string | null
          seo_description?: string | null
          seo_title?: string | null
          tagline?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      social_links: {
        Row: {
          active: boolean
          id: string
          platform: string
          sort: number
          url: string
        }
        Insert: {
          active?: boolean
          id?: string
          platform: string
          sort?: number
          url: string
        }
        Update: {
          active?: boolean
          id?: string
          platform?: string
          sort?: number
          url?: string
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          avatar_url: string | null
          created_at: string
          id: string
          location: string | null
          message: string
          name: string
          published: boolean
          rating: number
          sort: number
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          location?: string | null
          message: string
          name: string
          published?: boolean
          rating?: number
          sort?: number
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          id?: string
          location?: string | null
          message?: string
          name?: string
          published?: boolean
          rating?: number
          sort?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_first_admin: { Args: never; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
    }
    Enums: {
      app_role: "admin"
      category_type: "mobile" | "accessory" | "service"
      enquiry_source: "contact" | "service" | "product" | "repair"
      enquiry_status: "new" | "contacted" | "closed"
      product_type: "mobile" | "accessory"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
      category_type: ["mobile", "accessory", "service"],
      enquiry_source: ["contact", "service", "product", "repair"],
      enquiry_status: ["new", "contacted", "closed"],
      product_type: ["mobile", "accessory"],
    },
  },
} as const
