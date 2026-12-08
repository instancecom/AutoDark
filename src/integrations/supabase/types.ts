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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      frames: {
        Row: {
          created_at: string
          height: number
          id: string
          metadata: NonNullable<Json>
          name: string
          path: string
          user_id: string
          width: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height: number
          id?: string
          metadata?: NonNullable<Json>
          name: string
          path: string
          user_id: string
          width: number
        }
        Update: {
          created_at?: string
          height?: number
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          path?: string
          user_id?: string
          width?: number
        }
        Relationships: []
      }
      oauth_states: {
        Row: {
          created_at: string
          expires_at: string
          platform: string
          state_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          platform: string
          state_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          platform?: string
          state_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          name: string
          paused: boolean
          terms_accepted_at: string | null
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          name?: string
          paused?: boolean
          terms_accepted_at?: string | null
          timezone?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          paused?: boolean
          terms_accepted_at?: string | null
          timezone?: string
        }
        Relationships: []
      }
      publications: {
        Row: {
          created_at: string
          error: string | null
          id: string
          metadata: NonNullable<Json>
          platform: string
          provider_id: string | null
          scheduled_at: string
          status: string
          user_id: string
          video_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          metadata?: NonNullable<Json>
          platform: string
          provider_id?: string | null
          scheduled_at: string
          status?: string
          user_id: string
          video_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          metadata?: NonNullable<Json>
          platform?: string
          provider_id?: string | null
          scheduled_at?: string
          status?: string
          user_id?: string
          video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "publications_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      social_accounts: {
        Row: {
          connected_at: string
          id: string
          platform: string
          provider_account_id: string
          status: string
          user_id: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          connected_at?: string
          id?: string
          platform: string
          provider_account_id: string
          status?: string
          user_id: string
          username?: string | null
        }
        Update: {
          connected_at?: string
          id?: string
          platform?: string
          provider_account_id?: string
          status?: string
          user_id?: string
          username?: string | null
        }
        Relationships: []
      }
      social_tokens: {
        Row: {
          client_business_id: string | null
          expires_at: string | null
          id: string
          platform: string
          token_ciphertext: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_business_id?: string | null
          expires_at?: string | null
          id?: string
          platform: string
          token_ciphertext: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_business_id?: string | null
          expires_at?: string | null
          id?: string
          platform?: string
          token_ciphertext?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      videos: {
        Row: {
          created_at: string
          duration: number
          frame_id: string | null
          id: string
          metadata: NonNullable<Json>
          name: string
          path: string
          processed_path: string | null
          size_bytes: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration?: number
          frame_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name: string
          path: string
          processed_path?: string | null
          size_bytes: number
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration?: number
          frame_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          name?: string
          path?: string
          processed_path?: string | null
          size_bytes?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "videos_frame_id_fkey"
            columns: ["frame_id"]
            isOneToOne: false
            referencedRelation: "frames"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_slots: {
        Row: {
          day: number
          id: string
          time: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: number
          id?: string
          time: string
          user_id: string
        }
        Update: {
          day?: number
          id?: string
          time?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      store_instagram_connection: {
        Args: {
          p_accounts?: Json
          p_business_id: string
          p_ciphertext: string
          p_expires_at?: string
          p_user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
