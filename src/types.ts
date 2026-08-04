export interface Reminder {
  id: number;
  date: string; // YYYY-MM-DD
  text: string;
  completed: boolean;
}

export interface WorkoutExercise {
  id?: number;
  workout_id?: number;
  exercise_name: string;
  sets: number;
  reps: string;
  weight: number;
  completed?: boolean;
}

export interface Workout {
  id: number;
  date: string; // YYYY-MM-DD
  title: string;
  notes?: string;
  exercises: WorkoutExercise[];
}

export interface Meal {
  id: number;
  date: string; // YYYY-MM-DD
  meal_type: string;
  description: string;
  amount: string; // e.g. "300g"
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface WeightLog {
  id: number;
  date: string; // YYYY-MM-DD
  weight: number;
}

export interface ExerciseDefinition {
  name: string;
  category: string;
  suggestedSets: number;
  suggestedReps: string;
  suggestedWeight: number;
}

export const EXERCISE_DATABASE: ExerciseDefinition[] = [
  // Peito
  { name: "Supino reto com barra", category: "Peito", suggestedSets: 4, suggestedReps: "8-10", suggestedWeight: 60 },
  { name: "Supino inclinado com halteres", category: "Peito", suggestedSets: 4, suggestedReps: "10-12", suggestedWeight: 22 },
  { name: "Crossover com cabo", category: "Peito", suggestedSets: 3, suggestedReps: "12", suggestedWeight: 15 },
  { name: "Peck Deck (Voador)", category: "Peito", suggestedSets: 3, suggestedReps: "12-15", suggestedWeight: 45 },
  { name: "Flexão de braço (Push-up)", category: "Peito", suggestedSets: 3, suggestedReps: "Até a falha", suggestedWeight: 0 },
  
  // Costas
  { name: "Remada curvada com barra", category: "Costas", suggestedSets: 4, suggestedReps: "8-10", suggestedWeight: 50 },
  { name: "Puxada alta na polia (Pulldown)", category: "Costas", suggestedSets: 4, suggestedReps: "10-12", suggestedWeight: 45 },
  { name: "Remada baixa com triângulo", category: "Costas", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 40 },
  { name: "Barra fixa (Pull-up)", category: "Costas", suggestedSets: 3, suggestedReps: "Máximo", suggestedWeight: 0 },
  { name: "Levantamento terra (Deadlift)", category: "Costas", suggestedSets: 3, suggestedReps: "5-8", suggestedWeight: 80 },

  // Pernas
  { name: "Agachamento livre com barra", category: "Pernas", suggestedSets: 4, suggestedReps: "8-10", suggestedWeight: 70 },
  { name: "Leg Press 45°", category: "Pernas", suggestedSets: 4, suggestedReps: "10-12", suggestedWeight: 160 },
  { name: "Cadeira extensora", category: "Pernas", suggestedSets: 3, suggestedReps: "12-15", suggestedWeight: 50 },
  { name: "Mesa flexora de posterior", category: "Pernas", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 35 },
  { name: "Elevação pélvica", category: "Pernas", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 60 },
  { name: "Afundo com halteres (Lunge)", category: "Pernas", suggestedSets: 3, suggestedReps: "10 (cada perna)", suggestedWeight: 12 },
  { name: "Panturrilha em pé máquina", category: "Pernas", suggestedSets: 4, suggestedReps: "15-20", suggestedWeight: 60 },

  // Ombros
  { name: "Desenvolvimento militar com barra", category: "Ombros", suggestedSets: 4, suggestedReps: "8-10", suggestedWeight: 30 },
  { name: "Desenvolvimento com halteres", category: "Ombros", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 18 },
  { name: "Elevação lateral com halteres", category: "Ombros", suggestedSets: 4, suggestedReps: "12-15", suggestedWeight: 10 },
  { name: "Elevação frontal com halteres", category: "Ombros", suggestedSets: 3, suggestedReps: "12", suggestedWeight: 10 },
  { name: "Crucifixo invertido (Posterior de ombro)", category: "Ombros", suggestedSets: 3, suggestedReps: "12-15", suggestedWeight: 8 },

  // Braços (Bíceps e Tríceps)
  { name: "Rosca direta com barra W", category: "Braços", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 25 },
  { name: "Rosca alternada com halteres", category: "Braços", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 14 },
  { name: "Rosca martelo com halteres", category: "Braços", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 12 },
  { name: "Tríceps pulley (Corda ou Barra)", category: "Braços", suggestedSets: 4, suggestedReps: "12-15", suggestedWeight: 25 },
  { name: "Tríceps testa com barra W", category: "Braços", suggestedSets: 3, suggestedReps: "10-12", suggestedWeight: 20 },
  { name: "Tríceps francês unilateral", category: "Braços", suggestedSets: 3, suggestedReps: "12", suggestedWeight: 10 },

  // Abdomen / Core
  { name: "Abdominal supra no solo", category: "Core", suggestedSets: 3, suggestedReps: "15-20", suggestedWeight: 0 },
  { name: "Elevação de pernas suspenso", category: "Core", suggestedSets: 3, suggestedReps: "12-15", suggestedWeight: 0 },
  { name: "Prancha abdominal isométrica", category: "Core", suggestedSets: 3, suggestedReps: "60 segundos", suggestedWeight: 0 }
];
