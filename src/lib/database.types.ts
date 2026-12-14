/**
 * Database types for supabase-js. They mirror supabase/migrations; after
 * changing the schema you can regenerate an equivalent file with
 *   npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "student" | "admin";
export type AttemptStatus = "in_progress" | "submitted" | "abandoned";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; full_name: string; role: UserRole; created_at: string };
        Insert: { id: string; full_name?: string; role?: UserRole; created_at?: string };
        Update: { full_name?: string };
        Relationships: [];
      };
      lessons: {
        Row: {
          id: string;
          title: string;
          description: string;
          position: number;
          is_published: boolean;
          allow_study: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          position?: number;
          is_published?: boolean;
          allow_study?: boolean;
        };
        Update: {
          title?: string;
          description?: string;
          position?: number;
          is_published?: boolean;
          allow_study?: boolean;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          id: string;
          lesson_id: string;
          prompt: string;
          choices: Json;
          correct_choice: string;
          explanation: string | null;
          source: string | null;
          source_number: number | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          lesson_id: string;
          prompt: string;
          choices: Json;
          correct_choice: string;
          explanation?: string | null;
          source?: string | null;
          source_number?: number | null;
          is_active?: boolean;
        };
        Update: {
          lesson_id?: string;
          prompt?: string;
          choices?: Json;
          correct_choice?: string;
          explanation?: string | null;
          source?: string | null;
          source_number?: number | null;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "questions_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_attempts: {
        Row: {
          id: string;
          user_id: string;
          lesson_id: string;
          question_count: number;
          status: AttemptStatus;
          current_index: number;
          started_at: string;
          updated_at: string;
          completed_at: string | null;
          score: number | null;
        };
        Insert: never;
        Update: { current_index?: number };
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      attempt_questions: {
        Row: { attempt_id: string; question_id: string; display_order: number };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "attempt_questions_attempt_id_fkey";
            columns: ["attempt_id"];
            isOneToOne: false;
            referencedRelation: "quiz_attempts";
            referencedColumns: ["id"];
          },
        ];
      };
      attempt_answers: {
        Row: { attempt_id: string; question_id: string; selected_choice: string; answered_at: string };
        Insert: { attempt_id: string; question_id: string; selected_choice: string };
        Update: { selected_choice?: string };
        Relationships: [
          {
            foreignKeyName: "attempt_answers_attempt_id_fkey";
            columns: ["attempt_id"];
            isOneToOne: false;
            referencedRelation: "quiz_attempts";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      list_lessons: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          title: string;
          description: string;
          position: number;
          is_published: boolean;
          allow_study: boolean;
          question_count: number;
        }[];
      };
      get_study_questions: {
        Args: { p_lesson_id: string };
        Returns: {
          question_id: string;
          source_number: number | null;
          prompt: string;
          choices: Json;
          correct_choice: string;
          explanation: string | null;
        }[];
      };
      start_attempt: {
        Args: { p_lesson_id: string; p_count?: number | null; p_replace?: boolean };
        Returns: string;
      };
      get_attempt_questions: {
        Args: { p_attempt_id: string };
        Returns: {
          display_order: number;
          question_id: string;
          prompt: string;
          choices: Json;
          selected_choice: string | null;
          correct_choice: string | null;
          explanation: string | null;
        }[];
      };
      submit_attempt: { Args: { p_attempt_id: string }; Returns: number };
      abandon_attempt: { Args: { p_attempt_id: string }; Returns: undefined };
      attempt_points: { Args: { p_score: number; p_count: number }; Returns: number };
      get_leaderboard: {
        Args: { p_period?: "week" | "month" | "all"; p_lesson_id?: string | null; p_limit?: number };
        Returns: {
          rank: number;
          player_name: string;
          points: number;
          quizzes: number;
          correct: number;
          answered: number;
          best_percent: number | null;
          is_me: boolean;
        }[];
      };
      get_player_stats: {
        Args: Record<PropertyKey, never>;
        Returns: { points: number; quizzes: number; correct: number; rank: number | null; players: number }[];
      };
      attempt_answer_counts: { Args: { p_attempt_ids: string[] }; Returns: { attempt_id: string; answered: number }[] };
    };
    Enums: { user_role: UserRole; attempt_status: AttemptStatus };
    CompositeTypes: { [_ in never]: never };
  };
}
