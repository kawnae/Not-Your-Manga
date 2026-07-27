export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      account_deletion_requests: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          request_id: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          request_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          request_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          manga_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          manga_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          manga_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_pages: {
        Row: {
          chapter_id: string
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          mime_type: string
          page_number: number
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        Insert: {
          chapter_id: string
          checksum_sha256?: string | null
          created_at?: string
          etag?: string | null
          file_name: string
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          intent_expires_at?: string | null
          mime_type: string
          page_number: number
          r2_object_key: string
          updated_at?: string
          upload_status: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          chapter_id?: string
          checksum_sha256?: string | null
          created_at?: string
          etag?: string | null
          file_name?: string
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          intent_expires_at?: string | null
          mime_type?: string
          page_number?: number
          r2_object_key?: string
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chapter_pages_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapter_pages_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          chapter_number: number
          created_at: string
          created_by: string | null
          id: string
          manga_id: string
          publication_status: string
          published_at: string | null
          title: string | null
          updated_at: string
          volume_number: number | null
        }
        Insert: {
          chapter_number: number
          created_at?: string
          created_by?: string | null
          id?: string
          manga_id: string
          publication_status?: string
          published_at?: string | null
          title?: string | null
          updated_at?: string
          volume_number?: number | null
        }
        Update: {
          chapter_number?: number
          created_at?: string
          created_by?: string | null
          id?: string
          manga_id?: string
          publication_status?: string
          published_at?: string | null
          title?: string | null
          updated_at?: string
          volume_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chapters_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapters_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_user_id: string
          resolution_code: string | null
          resolution_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          comment_id: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_user_id: string
          resolution_code?: string | null
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_user_id?: string
          resolution_code?: string | null
          resolution_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reports_reporter_user_id_fkey"
            columns: ["reporter_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          chapter_id: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_spoiler: boolean
          manga_id: string | null
          moderated_at: string | null
          moderated_by: string | null
          moderation_reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          chapter_id?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_spoiler?: boolean
          manga_id?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          chapter_id?: string | null
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_spoiler?: boolean
          manga_id?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderation_reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_moderated_by_fkey"
            columns: ["moderated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      copyright_complaints: {
        Row: {
          authority_statement: boolean
          complainant_name: string
          contact_email: string
          copyrighted_work: string
          created_at: string
          good_faith_statement: boolean
          id: string
          infringing_material: string
          material_url: string
          request_id: string | null
          status: string
        }
        Insert: {
          authority_statement: boolean
          complainant_name: string
          contact_email: string
          copyrighted_work: string
          created_at?: string
          good_faith_statement: boolean
          id?: string
          infringing_material: string
          material_url: string
          request_id?: string | null
          status?: string
        }
        Update: {
          authority_statement?: boolean
          complainant_name?: string
          contact_email?: string
          copyrighted_work?: string
          created_at?: string
          good_faith_statement?: boolean
          id?: string
          infringing_material?: string
          material_url?: string
          request_id?: string | null
          status?: string
        }
        Relationships: []
      }
      genres: {
        Row: {
          created_at: string
          id: number
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: number
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: number
          name?: string
          slug?: string
        }
        Relationships: []
      }
      legal_consent_records: {
        Row: {
          accepted_at: string
          acquisition_context: string
          document_type: string
          document_version: string
          id: string
          request_id: string | null
          user_id: string | null
        }
        Insert: {
          accepted_at?: string
          acquisition_context: string
          document_type: string
          document_version: string
          id?: string
          request_id?: string | null
          user_id?: string | null
        }
        Update: {
          accepted_at?: string
          acquisition_context?: string
          document_type?: string
          document_version?: string
          id?: string
          request_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      manga: {
        Row: {
          alternative_titles: string[]
          artist: string | null
          author: string
          created_at: string
          created_by: string | null
          id: string
          manga_type: string
          publication_status: string
          published_at: string | null
          release_year: number | null
          serialization: string | null
          series_status: string
          slug: string
          synopsis: string
          title: string
          updated_at: string
        }
        Insert: {
          alternative_titles?: string[]
          artist?: string | null
          author: string
          created_at?: string
          created_by?: string | null
          id?: string
          manga_type: string
          publication_status?: string
          published_at?: string | null
          release_year?: number | null
          serialization?: string | null
          series_status: string
          slug: string
          synopsis: string
          title: string
          updated_at?: string
        }
        Update: {
          alternative_titles?: string[]
          artist?: string | null
          author?: string
          created_at?: string
          created_by?: string | null
          id?: string
          manga_type?: string
          publication_status?: string
          published_at?: string | null
          release_year?: number | null
          serialization?: string | null
          series_status?: string
          slug?: string
          synopsis?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "manga_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      manga_covers: {
        Row: {
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          is_active: boolean
          manga_id: string
          mime_type: string
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        Insert: {
          checksum_sha256?: string | null
          created_at?: string
          etag?: string | null
          file_name: string
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          intent_expires_at?: string | null
          is_active?: boolean
          manga_id: string
          mime_type: string
          r2_object_key: string
          updated_at?: string
          upload_status: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          checksum_sha256?: string | null
          created_at?: string
          etag?: string | null
          file_name?: string
          file_size_bytes?: number | null
          height?: number | null
          id?: string
          intent_expires_at?: string | null
          is_active?: boolean
          manga_id?: string
          mime_type?: string
          r2_object_key?: string
          updated_at?: string
          upload_status?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "manga_covers_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manga_covers_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      manga_genres: {
        Row: {
          genre_id: number
          manga_id: string
        }
        Insert: {
          genre_id: number
          manga_id: string
        }
        Update: {
          genre_id?: number
          manga_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "manga_genres_genre_id_fkey"
            columns: ["genre_id"]
            isOneToOne: false
            referencedRelation: "genres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manga_genres_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
        ]
      }
      manga_statistics: {
        Row: {
          bookmark_count: number
          comment_count: number
          manga_id: string
          published_chapter_count: number
          rating_average: number
          rating_count: number
          updated_at: string
          view_count: number
        }
        Insert: {
          bookmark_count?: number
          comment_count?: number
          manga_id: string
          published_chapter_count?: number
          rating_average?: number
          rating_count?: number
          updated_at?: string
          view_count?: number
        }
        Update: {
          bookmark_count?: number
          comment_count?: number
          manga_id?: string
          published_chapter_count?: number
          rating_average?: number
          rating_count?: number
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "manga_statistics_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: true
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action_type: string
          actor_user_id: string
          created_at: string
          id: string
          internal_note: string | null
          previous_state: Json
          reason_code: string | null
          request_id: string | null
          resulting_state: Json
          target_comment_id: string | null
          target_report_id: string | null
          target_user_id: string | null
        }
        Insert: {
          action_type: string
          actor_user_id: string
          created_at?: string
          id?: string
          internal_note?: string | null
          previous_state?: Json
          reason_code?: string | null
          request_id?: string | null
          resulting_state?: Json
          target_comment_id?: string | null
          target_report_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          action_type?: string
          actor_user_id?: string
          created_at?: string
          id?: string
          internal_note?: string | null
          previous_state?: Json
          reason_code?: string | null
          request_id?: string | null
          resulting_state?: Json
          target_comment_id?: string | null
          target_report_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_comment_id_fkey"
            columns: ["target_comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_report_id_fkey"
            columns: ["target_report_id"]
            isOneToOne: false
            referencedRelation: "comment_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "moderation_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
          username: string | null
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      ratings: {
        Row: {
          created_at: string
          manga_id: string
          rating: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          manga_id: string
          rating: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          manga_id?: string
          rating?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ratings_manga_id_fkey"
            columns: ["manga_id"]
            isOneToOne: false
            referencedRelation: "manga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_progress: {
        Row: {
          chapter_id: string
          completed: boolean
          completed_at: string | null
          created_at: string
          last_page_number: number
          updated_at: string
          user_id: string
        }
        Insert: {
          chapter_id: string
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          last_page_number: number
          updated_at?: string
          user_id: string
        }
        Update: {
          chapter_id?: string
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          last_page_number?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_progress_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_moderation_status: {
        Row: {
          created_at: string
          internal_note: string | null
          reason_code: string | null
          status: string
          suspended_until: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          internal_note?: string | null
          reason_code?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          internal_note?: string | null
          reason_code?: string | null
          status?: string
          suspended_until?: string | null
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_moderation_status_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_moderation_status_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_activate_cover: {
        Args: { p_cover_id: string }
        Returns: {
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          is_active: boolean
          manga_id: string
          mime_type: string
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "manga_covers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_begin_account_deletion_assist: {
        Args: { p_request_id?: string; p_target_user_id: string }
        Returns: string
      }
      admin_create_manga_with_genres: {
        Args: {
          p_alternative_titles: string[]
          p_artist: string
          p_author: string
          p_genre_ids: number[]
          p_manga_type: string
          p_publication_status: string
          p_published_at: string
          p_release_year: number
          p_serialization: string
          p_series_status: string
          p_slug: string
          p_synopsis: string
          p_title: string
        }
        Returns: string
      }
      admin_delete_chapter_safe: {
        Args: { p_chapter_id: string }
        Returns: Json
      }
      admin_delete_manga_safe: {
        Args: { p_confirmation_title: string; p_manga_id: string }
        Returns: Json
      }
      admin_finalize_chapter_page_upload: {
        Args: {
          p_checksum_sha256?: string
          p_etag: string
          p_file_size_bytes: number
          p_final_object_key: string
          p_height: number
          p_page_id: string
          p_width: number
        }
        Returns: {
          chapter_id: string
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          mime_type: string
          page_number: number
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "chapter_pages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_finalize_cover_upload: {
        Args: {
          p_activate?: boolean
          p_checksum_sha256?: string
          p_cover_id: string
          p_etag: string
          p_file_size_bytes: number
          p_final_object_key: string
          p_height: number
          p_width: number
        }
        Returns: {
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          is_active: boolean
          manga_id: string
          mime_type: string
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "manga_covers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_mark_media_failed: {
        Args: { p_id: string; p_kind: string }
        Returns: undefined
      }
      admin_moderate_comment: {
        Args: {
          p_action: string
          p_comment_id: string
          p_internal_note: string
          p_reason_code: string
          p_request_id?: string
        }
        Returns: {
          body: string
          chapter_id: string | null
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_spoiler: boolean
          manga_id: string | null
          moderated_at: string | null
          moderated_by: string | null
          moderation_reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "comments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_reorder_chapter_pages: {
        Args: { p_chapter_id: string; p_ordered_page_ids: string[] }
        Returns: {
          chapter_id: string
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          mime_type: string
          page_number: number
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "chapter_pages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_reserve_chapter_page_uploads: {
        Args: {
          p_chapter_id: string
          p_intent_expires_at: string
          p_pages: Json
        }
        Returns: {
          chapter_id: string
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          mime_type: string
          page_number: number
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "chapter_pages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_reserve_cover_upload: {
        Args: {
          p_claimed_bytes: number
          p_file_name: string
          p_intent_expires_at: string
          p_manga_id: string
          p_mime_type: string
          p_r2_object_key: string
        }
        Returns: {
          checksum_sha256: string | null
          created_at: string
          etag: string | null
          file_name: string
          file_size_bytes: number | null
          height: number | null
          id: string
          intent_expires_at: string | null
          is_active: boolean
          manga_id: string
          mime_type: string
          r2_object_key: string
          updated_at: string
          upload_status: string
          uploaded_by: string | null
          width: number | null
        }
        SetofOptions: {
          from: "*"
          to: "manga_covers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_resolve_comment_report: {
        Args: {
          p_action: string
          p_comment_action?: string
          p_internal_note: string
          p_report_id: string
          p_request_id?: string
          p_resolution_code: string
        }
        Returns: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_user_id: string
          resolution_code: string | null
          resolution_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "comment_reports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_user_moderation: {
        Args: {
          p_action: string
          p_internal_note: string
          p_reason_code: string
          p_request_id?: string
          p_suspended_until?: string
          p_target_user_id: string
        }
        Returns: {
          created_at: string
          internal_note: string | null
          reason_code: string | null
          status: string
          suspended_until: string | null
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "user_moderation_status"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_manga_with_genres: {
        Args: {
          p_alternative_titles: string[]
          p_artist: string
          p_author: string
          p_genre_ids: number[]
          p_manga_id: string
          p_manga_type: string
          p_publication_status: string
          p_published_at: string
          p_release_year: number
          p_serialization: string
          p_series_status: string
          p_slug: string
          p_synopsis: string
          p_title: string
        }
        Returns: string
      }
      begin_own_account_deletion: {
        Args: { p_request_id?: string }
        Returns: string
      }
      chapter_is_publicly_readable: {
        Args: { p_chapter_id: string }
        Returns: boolean
      }
      comment_parent_manga_id: {
        Args: { p_chapter_id: string; p_manga_id: string }
        Returns: string
      }
      get_own_community_access: {
        Args: never
        Returns: {
          restricted: boolean
          status: string
          suspended_until: string
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      is_admin_aal2: { Args: never; Returns: boolean }
      is_reserved_username: { Args: { candidate: string }; Returns: boolean }
      manga_is_published: { Args: { p_manga_id: string }; Returns: boolean }
      mark_account_deletion_completed: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      record_own_legal_consent: {
        Args: {
          p_acquisition_context: string
          p_document_type: string
          p_document_version: string
          p_request_id?: string
        }
        Returns: string
      }
      refresh_manga_bookmark_stats: {
        Args: { p_manga_id: string }
        Returns: undefined
      }
      refresh_manga_comment_stats: {
        Args: { p_manga_id: string }
        Returns: undefined
      }
      refresh_manga_published_chapter_stats: {
        Args: { p_manga_id: string }
        Returns: undefined
      }
      refresh_manga_rating_stats: {
        Args: { p_manga_id: string }
        Returns: undefined
      }
      submit_copyright_complaint: {
        Args: {
          p_authority: boolean
          p_complainant_name: string
          p_contact_email: string
          p_copyrighted_work: string
          p_good_faith: boolean
          p_infringing_material: string
          p_material_url: string
          p_request_id?: string
        }
        Returns: string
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
    Enums: {},
  },
} as const

