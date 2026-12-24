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
      collection_point_operators: {
        Row: {
          collection_point_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_point_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          collection_point_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_point_operators_collection_point_id_fkey"
            columns: ["collection_point_id"]
            isOneToOne: false
            referencedRelation: "collection_points"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_points: {
        Row: {
          accepted_materials: string[]
          active: boolean
          address: string
          created_at: string
          hours: string | null
          id: string
          lat: number | null
          lng: number | null
          name: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_materials?: string[]
          active?: boolean
          address: string
          created_at?: string
          hours?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          accepted_materials?: string[]
          active?: boolean
          address?: string
          created_at?: string
          hours?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      collection_request_items: {
        Row: {
          amount: number | null
          collected_quantity: number | null
          estimated_quantity: number | null
          material: string
          material_id: string
          request_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          collected_quantity?: number | null
          estimated_quantity?: number | null
          material: string
          material_id: string
          request_id: string
          unit: string
        }
        Update: {
          amount?: number | null
          collected_quantity?: number | null
          estimated_quantity?: number | null
          material?: string
          material_id?: string
          request_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_request_items_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "material_rates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "collection_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_requests: {
        Row: {
          address: string
          collected_at: string | null
          collector_id: string | null
          created_at: string
          estimated_fc: number | null
          finished_at: string | null
          id: string
          neighborhood: string
          notes: string
          origin: string
          period: string
          phone: string
          preferred_date: string | null
          review_reason: string | null
          reviewed_by: string | null
          status: string
          total_fc: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          collected_at?: string | null
          collector_id?: string | null
          created_at?: string
          estimated_fc?: number | null
          finished_at?: string | null
          id?: string
          neighborhood: string
          notes?: string
          origin?: string
          period?: string
          phone?: string
          preferred_date?: string | null
          review_reason?: string | null
          reviewed_by?: string | null
          status?: string
          total_fc?: number | null
          user_id: string
        }
        Update: {
          address?: string
          collected_at?: string | null
          collector_id?: string | null
          created_at?: string
          estimated_fc?: number | null
          finished_at?: string | null
          id?: string
          neighborhood?: string
          notes?: string
          origin?: string
          period?: string
          phone?: string
          preferred_date?: string | null
          review_reason?: string | null
          reviewed_by?: string | null
          status?: string
          total_fc?: number | null
          user_id?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          read: boolean
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          read?: boolean
          subject?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          read?: boolean
          subject?: string | null
        }
        Relationships: []
      }
      material_rates: {
        Row: {
          active: boolean
          examples: string
          fenix_per_unit: number
          id: string
          material: string
          quantity_per_fenix: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          examples?: string
          fenix_per_unit?: number
          id?: string
          material: string
          quantity_per_fenix: number
          unit?: string
        }
        Update: {
          active?: boolean
          examples?: string
          fenix_per_unit?: number
          id?: string
          material?: string
          quantity_per_fenix?: number
          unit?: string
        }
        Relationships: []
      }
      mobile_collection_settings: {
        Row: {
          id: boolean
          max_collection_fc: number
          max_daily_fc: number
          min_request_fc: number
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          max_collection_fc?: number
          max_daily_fc?: number
          min_request_fc?: number
        }
        Update: {
          id?: boolean
          max_collection_fc?: number
          max_daily_fc?: number
          min_request_fc?: number
        }
        Relationships: []
      }
      mobile_collectors: {
        Row: {
          active: boolean
          created_at: string
          material_ids: string[]
          neighborhoods: string[]
          photo_path: string | null
          schedule: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          material_ids?: string[]
          neighborhoods: string[]
          photo_path?: string | null
          schedule?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          material_ids?: string[]
          neighborhoods?: string[]
          photo_path?: string | null
          schedule?: string
          user_id?: string
        }
        Relationships: []
      }
      mobile_material_rates: {
        Row: {
          active: boolean
          fenix_per_unit: number
          material_id: string
          quantity_per_fenix: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          fenix_per_unit?: number
          material_id: string
          quantity_per_fenix: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          fenix_per_unit?: number
          material_id?: string
          quantity_per_fenix?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mobile_material_rates_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: true
            referencedRelation: "material_rates"
            referencedColumns: ["id"]
          },
        ]
      }
      monitoring_alerts: {
        Row: {
          created_at: string
          id: string
          label: string
          level: string
          message: string
          metric_key: string
          notified: boolean
          threshold: number
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          level: string
          message: string
          metric_key: string
          notified?: boolean
          threshold: number
          value: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          level?: string
          message?: string
          metric_key?: string
          notified?: boolean
          threshold?: number
          value?: number
        }
        Relationships: []
      }
      monitoring_thresholds: {
        Row: {
          created_at: string
          crit_value: number
          direction: string
          enabled: boolean
          id: string
          label: string
          metric_key: string
          unit: string
          updated_at: string
          warn_value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crit_value: number
          direction?: string
          enabled?: boolean
          id?: string
          label: string
          metric_key: string
          unit?: string
          updated_at?: string
          warn_value: number
        }
        Update: {
          created_at?: string
          crit_value?: number
          direction?: string
          enabled?: boolean
          id?: string
          label?: string
          metric_key?: string
          unit?: string
          updated_at?: string
          warn_value?: number
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      order_pickup_codes: {
        Row: {
          code: string
          customer_id: string
          order_id: string | null
          system_order_id: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string
          customer_id: string
          order_id?: string | null
          system_order_id?: string | null
          used_at?: string | null
        }
        Update: {
          code?: string
          customer_id?: string
          order_id?: string | null
          system_order_id?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_pickup_codes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_pickup_codes_system_order_id_fkey"
            columns: ["system_order_id"]
            isOneToOne: true
            referencedRelation: "system_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          customer_id: string
          customer_name: string | null
          customer_phone: string | null
          id: string
          product_id: string | null
          product_name: string
          quantity: number
          released_at: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_id: string
          total_fc: number
          unit_price_fc: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          product_id?: string | null
          product_name: string
          quantity?: number
          released_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          store_id: string
          total_fc?: number
          unit_price_fc?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          released_at?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          store_id?: string
          total_fc?: number
          unit_price_fc?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string
          name?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          category: string
          created_at: string
          description: string | null
          featured: boolean
          id: string
          image_url: string | null
          name: string
          price_fc: number
          stock: number | null
          store_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          image_url?: string | null
          name: string
          price_fc?: number
          stock?: number | null
          store_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          featured?: boolean
          id?: string
          image_url?: string | null
          name?: string
          price_fc?: number
          stock?: number | null
          store_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          balance: number
          cpf: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
          level: string
          member_code: string
          month_recycled_kg: number
          monthly_goal_fc: number | null
          pending_balance: number
          phone: string | null
          show_in_ranking: boolean
          total_recycled_kg: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          cpf?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          level?: string
          member_code?: string
          month_recycled_kg?: number
          monthly_goal_fc?: number | null
          pending_balance?: number
          phone?: string | null
          show_in_ranking?: boolean
          total_recycled_kg?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          cpf?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          level?: string
          member_code?: string
          month_recycled_kg?: number
          monthly_goal_fc?: number | null
          pending_balance?: number
          phone?: string | null
          show_in_ranking?: boolean
          total_recycled_kg?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          image_url: string | null
          link_url: string | null
          start_date: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          image_url?: string | null
          link_url?: string | null
          start_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          image_url?: string | null
          link_url?: string | null
          start_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      stores: {
        Row: {
          active: boolean
          address: string | null
          category: string | null
          created_at: string
          description: string | null
          email: string | null
          id: string
          logo_url: string | null
          name: string
          owner_id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          logo_url?: string | null
          name: string
          owner_id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          address?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          owner_id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      system_orders: {
        Row: {
          created_at: string
          customer_id: string
          customer_name: string | null
          customer_phone: string | null
          id: string
          product_id: string | null
          product_name: string
          quantity: number
          status: Database["public"]["Enums"]["order_status"]
          total_fc: number
          unit_price_fc: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          product_id?: string | null
          product_name: string
          quantity: number
          status?: Database["public"]["Enums"]["order_status"]
          total_fc: number
          unit_price_fc: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          customer_name?: string | null
          customer_phone?: string | null
          id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          status?: Database["public"]["Enums"]["order_status"]
          total_fc?: number
          unit_price_fc?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount: number
          category: string
          collection_point_id: string | null
          collection_request_id: string | null
          created_at: string
          description: string
          id: string
          material: string | null
          recorded_by: string | null
          type: string
          unit: string | null
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string
          collection_point_id?: string | null
          collection_request_id?: string | null
          created_at?: string
          description?: string
          id?: string
          material?: string | null
          recorded_by?: string | null
          type: string
          unit?: string | null
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          amount?: number
          category?: string
          collection_point_id?: string | null
          collection_request_id?: string | null
          created_at?: string
          description?: string
          id?: string
          material?: string | null
          recorded_by?: string | null
          type?: string
          unit?: string | null
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_collection_point_id_fkey"
            columns: ["collection_point_id"]
            isOneToOne: false
            referencedRelation: "collection_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_collection_request_id_fkey"
            columns: ["collection_request_id"]
            isOneToOne: false
            referencedRelation: "collection_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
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
      _compute_db_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_collection_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_record_transaction: {
        Args: {
          _amount?: number
          _collection_point_id?: string
          _description?: string
          _material_id?: string
          _mode: string
          _quantity?: number
          _user_id: string
        }
        Returns: Json
      }
      admin_review_collection: {
        Args: { _action: string; _expected_total?: number; _request_id: string }
        Returns: undefined
      }
      available_partner_store_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      can_view_collector_photo: { Args: { _path: string }; Returns: boolean }
      cancel_collection: { Args: { _request_id: string }; Returns: undefined }
      cancel_store_order: { Args: { _order_id: string }; Returns: Json }
      cleanup_old_orders: { Args: Record<PropertyKey, never>; Returns: number }
      collection_request_json: {
        Args: {
          _contact: boolean
          _request: Omit<
            Database["public"]["Tables"]["collection_requests"]["Row"],
            Database["public"]["Tables"]["collection_requests"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      collector_covers: {
        Args: {
          _collector_id: string
          _material_ids: string[]
          _neighborhood: string
        }
        Returns: boolean
      }
      collector_record_collection: {
        Args: {
          _code?: string
          _items: Json
          _neighborhood?: string
          _request_id: string
          _without_phone?: boolean
        }
        Returns: Json
      }
      collector_requests: { Args: Record<PropertyKey, never>; Returns: Json }
      collector_update_request: {
        Args: { _action: string; _request_id: string }
        Returns: undefined
      }
      confirm_collection: {
        Args: { _accept: boolean; _expected_total: number; _request_id: string }
        Returns: string
      }
      credit_recycling: {
        Args: {
          _collection_point_id: string
          _description: string
          _material_id: string
          _quantity: number
          _recorded_by: string
          _user_id: string
        }
        Returns: Json
      }
      deliver_store_order: { Args: { _order_id: string }; Returns: Json }
      find_recycler: { Args: { _code: string }; Returns: Json }
      finish_collection: { Args: { _request_id: string }; Returns: undefined }
      format_fc: { Args: { _amount: number }; Returns: string }
      generate_short_code: { Args: Record<PropertyKey, never>; Returns: string }
      get_db_metrics: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_admin: { Args: { _user_id: string }; Returns: boolean }
      is_active_user: { Args: { _user_id: string }; Returns: boolean }
      is_fifth_business_day: { Args: { _d: string }; Returns: boolean }
      is_mobile_collector: { Args: { _user_id: string }; Returns: boolean }
      is_point_operator: {
        Args: { _collection_point_id?: string; _user_id: string }
        Returns: boolean
      }
      is_store_available: { Args: { _store_id: string }; Returns: boolean }
      mark_notifications_read: { Args: { _id?: string }; Returns: undefined }
      mobile_collection_areas: {
        Args: Record<PropertyKey, never>
        Returns: {
          neighborhood: string
          schedules: string[]
        }[]
      }
      my_collection_requests: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      normalize_short_code: { Args: { _code: string }; Returns: string }
      notify_user: {
        Args: { _body: string; _link: string; _title: string; _user_id: string }
        Returns: undefined
      }
      operator_recent_records: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          created_at: string
          id: string
          material: string
          point_name: string
          quantity: number
          recycler_name: string
          unit: string
        }[]
      }
      operator_record_recycling: {
        Args: {
          _collection_point_id: string
          _material_id: string
          _quantity: number
          _user_id: string
        }
        Returns: Json
      }
      owns_store: {
        Args: { _store_id: string; _user_id: string }
        Returns: boolean
      }
      pickup_order: {
        Args: { _code: string; _confirm?: boolean }
        Returns: Json
      }
      price_mobile_items: {
        Args: { _items: Json }
        Returns: {
          amount: number
          material: string
          material_id: string
          quantity: number
          unit: string
        }[]
      }
      process_system_order: {
        Args: {
          _order_id: string
          _status: Database["public"]["Enums"]["order_status"]
        }
        Returns: Json
      }
      recycling_ranking: {
        Args: { _month_only?: boolean }
        Returns: {
          display_name: string
          is_me: boolean
          place: number
          total_fc: number
        }[]
      }
      redeem_store_product: {
        Args: { _product_id: string; _quantity?: number }
        Returns: Json
      }
      redeem_system_product: {
        Args: { _product_id: string; _quantity?: number }
        Returns: Json
      }
      release_collection: { Args: { _request_id: string }; Returns: undefined }
      release_pending_earnings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_pending_if_due: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_collection: {
        Args: {
          _address: string
          _items: Json
          _neighborhood: string
          _notes: string
          _period: string
          _phone: string
          _preferred_date: string
        }
        Returns: string
      }
      send_collection_to_review: {
        Args: { _reason: string; _request_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "lojista"
      order_status:
        | "pendente"
        | "separacao"
        | "enviado"
        | "entregue"
        | "cancelado"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "moderator", "user", "lojista"],
      order_status: [
        "pendente",
        "separacao",
        "enviado",
        "entregue",
        "cancelado",
      ],
    },
  },
} as const
