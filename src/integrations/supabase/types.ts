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
      auction_bid_totals: {
        Row: {
          bid_count: number
          current_bid: number
          updated_at: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          bid_count?: number
          current_bid?: number
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          bid_count?: number
          current_bid?: number
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_bid_totals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_broadcasts: {
        Row: {
          active: boolean
          auction_id: string
          updated_at: string
          viewer_count: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          auction_id: string
          updated_at?: string
          viewer_count?: number
        }
        Update: {
          active?: boolean
          auction_id?: string
          updated_at?: string
          viewer_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "auction_broadcasts_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: true
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      auctions: {
        Row: {
          created_at: string
          creator_id: string
          description: string | null
          end_time: string
          host_suspended: boolean
          id: string
          start_time: string
          starting_price: number
          status: string
          stream_mode: string
          stream_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          description?: string | null
          end_time: string
          host_suspended?: boolean
          id?: string
          start_time: string
          starting_price?: number
          status?: string
          stream_mode?: string
          stream_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          description?: string | null
          end_time?: string
          host_suspended?: boolean
          id?: string
          start_time?: string
          starting_price?: number
          status?: string
          stream_mode?: string
          stream_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      bids: {
        Row: {
          amount: number
          created_at: string
          id: string
          user_id: string
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          user_id: string
          vehicle_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          user_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bids_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      blacklisted_bidders: {
        Row: {
          blacklisted_at: string
          id: string
          reason: string
          reinstated_at: string | null
          reinstated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blacklisted_at?: string
          id?: string
          reason?: string
          reinstated_at?: string | null
          reinstated_by?: string | null
          user_id: string
        }
        Update: {
          blacklisted_at?: string
          id?: string
          reason?: string
          reinstated_at?: string | null
          reinstated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      businesses: {
        Row: {
          city: string | null
          close_time: string | null
          created_at: string
          description: string | null
          id: string
          location_lat: number | null
          location_lng: number | null
          location_source: string | null
          location_verified_at: string | null
          name: string
          open_days: string[] | null
          open_time: string | null
          owner_id: string
          phone: string | null
          state: string | null
          street_address: string | null
          subscription_active: boolean
          type: string
          updated_at: string
          visible_on_map: boolean
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          close_time?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_source?: string | null
          location_verified_at?: string | null
          name: string
          open_days?: string[] | null
          open_time?: string | null
          owner_id: string
          phone?: string | null
          state?: string | null
          street_address?: string | null
          subscription_active?: boolean
          type: string
          updated_at?: string
          visible_on_map?: boolean
          zip_code?: string | null
        }
        Update: {
          city?: string | null
          close_time?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_source?: string | null
          location_verified_at?: string | null
          name?: string
          open_days?: string[] | null
          open_time?: string | null
          owner_id?: string
          phone?: string | null
          state?: string | null
          street_address?: string | null
          subscription_active?: boolean
          type?: string
          updated_at?: string
          visible_on_map?: boolean
          zip_code?: string | null
        }
        Relationships: []
      }
      content_reports: {
        Row: {
          content_snapshot: string | null
          created_at: string
          id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          content_snapshot?: string | null
          created_at?: string
          id?: string
          reason: string
          reported_user_id: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          content_snapshot?: string | null
          created_at?: string
          id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      listing_import_staging: {
        Row: {
          city: string | null
          id: string
          location_lat: number | null
          location_lng: number | null
          location_source: string | null
          name: string
          phone: string | null
          state: string | null
          street_address: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          id: string
          location_lat?: number | null
          location_lng?: number | null
          location_source?: string | null
          name: string
          phone?: string | null
          state?: string | null
          street_address?: string | null
          zip_code?: string | null
        }
        Update: {
          city?: string | null
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_source?: string | null
          name?: string
          phone?: string | null
          state?: string | null
          street_address?: string | null
          zip_code?: string | null
        }
        Relationships: []
      }
      livekit_webhook_receipts: {
        Row: {
          event_id: string
          processed_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          processed_at?: string
        }
        Update: {
          event_id?: string
          processed_at?: string
        }
        Relationships: []
      }
      media_host_leases: {
        Row: {
          auction_id: string
          expires_at: string
          identity: string
          missing_since: string | null
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          expires_at: string
          identity: string
          missing_since?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          auction_id?: string
          expires_at?: string
          identity?: string
          missing_since?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_host_leases_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: true
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      media_request_limits: {
        Row: {
          requests: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          requests: number
          user_id: string
          window_start: string
        }
        Update: {
          requests?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          channel: string
          content: string
          created_at: string
          id: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel?: string
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          content: string
          created_at: string
          id: string
          read_status: boolean
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          read_status?: boolean
          type: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          read_status?: boolean
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      phone_access_audit: {
        Row: {
          action: string
          actor_id: string
          id: number
          mfa_verified_at: string | null
          occurred_at: string
          outcome: string
          reason: string | null
          target_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          id?: never
          mfa_verified_at?: string | null
          occurred_at?: string
          outcome: string
          reason?: string | null
          target_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          id?: never
          mfa_verified_at?: string | null
          occurred_at?: string
          outcome?: string
          reason?: string | null
          target_id?: string
        }
        Relationships: []
      }
      plaid_connections: {
        Row: {
          access_token: string
          available_balance: number
          created_at: string
          id: string
          item_id: string
          last_balance_check: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          available_balance?: number
          created_at?: string
          id?: string
          item_id: string
          last_balance_check?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          available_balance?: number
          created_at?: string
          id?: string
          item_id?: string
          last_balance_check?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          business_name: string | null
          created_at: string
          id: string
          location_lat: number | null
          location_lng: number | null
          name: string | null
          phone: string | null
          search_radius_miles: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          business_name?: string | null
          created_at?: string
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          name?: string | null
          phone?: string | null
          search_radius_miles?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          business_name?: string | null
          created_at?: string
          id?: string
          location_lat?: number | null
          location_lng?: number | null
          name?: string | null
          phone?: string | null
          search_radius_miles?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      review_responses: {
        Row: {
          created_at: string
          id: string
          responder_id: string
          response: string
          review_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          responder_id: string
          response: string
          review_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          responder_id?: string
          response?: string
          review_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_responses_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          business_id: string
          comment: string | null
          created_at: string
          id: string
          rating: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          business_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      security_scans: {
        Row: {
          id: string
          ran_at: string
          results: NonNullable<Json>
          source: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          ran_at?: string
          results: NonNullable<Json>
          source: string
        }
        Update: {
          id?: string
          ran_at?: string
          results?: NonNullable<Json>
          source?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          auction_host_approved: boolean
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auction_host_approved?: boolean
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          auction_host_approved?: boolean
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vehicles: {
        Row: {
          auction_id: string
          condition: string | null
          created_at: string
          id: string
          images: Json | null
          make: string
          model: string
          title_status: string | null
          vin: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          condition?: string | null
          created_at?: string
          id?: string
          images?: Json | null
          make: string
          model: string
          title_status?: string | null
          vin?: string | null
          year: number
        }
        Update: {
          auction_id?: string
          condition?: string | null
          created_at?: string
          id?: string
          images?: Json | null
          make?: string
          model?: string
          title_status?: string | null
          vin?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      plaid_connections_safe: {
        Row: {
          available_balance: number | null
          created_at: string | null
          id: string | null
          item_id: string | null
          last_balance_check: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          available_balance?: number | null
          created_at?: string | null
          id?: string | null
          item_id?: string | null
          last_balance_check?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          available_balance?: number | null
          created_at?: string | null
          id?: string | null
          item_id?: string | null
          last_balance_check?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      profiles_public: {
        Row: {
          avatar_url: string | null
          business_name: string | null
          name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          business_name?: string | null
          name?: string | null
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          business_name?: string | null
          name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      account_deletion_blocker: { Args: { p_user_id: string }; Returns: string }
      admin_security_scan: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_key: string
          issue_count: number
          items: string
          passed: boolean
        }[]
      }
      can_host_auction: { Args: { _user_id: string }; Returns: boolean }
      claim_media_host: {
        Args: {
          p_auction_id: string
          p_identity: string
          p_session_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      create_auction_with_vehicle: {
        Args: {
          _condition: string
          _description: string
          _end_time: string
          _make: string
          _model: string
          _start_time: string
          _starting_price: number
          _stream_mode: string
          _stream_url: string
          _title: string
          _vin: string
          _year: number
        }
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      erase_account: { Args: { p_user_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      member_phone_access: {
        Args: {
          p_aal: string
          p_action: string
          p_actor: string
          p_founder: string
          p_mfa_at: string
          p_reason: string
          p_step_up_failed: boolean
          p_target: string
        }
        Returns: {
          result_outcome: string
          result_value: string
        }[]
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          business_name: string
          name: string
          phone: string
        }[]
      }
      place_bid_atomic: {
        Args: { p_amount: number; p_user_id: string; p_vehicle_id: string }
        Returns: string
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      refresh_auction_bid_total: {
        Args: { target_vehicle_id: string }
        Returns: undefined
      }
      save_security_scan: { Args: { _source: string }; Returns: Json }
      security_scan_checks: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_key: string
          issue_count: number
          items: string
          passed: boolean
        }[]
      }
      take_media_request: { Args: { p_user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "customer" | "broker" | "dealer" | "admin" | "title_company"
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
      app_role: ["customer", "broker", "dealer", "admin", "title_company"],
    },
  },
} as const
