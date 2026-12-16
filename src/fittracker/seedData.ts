import type { Template, TemplateExercise } from './types';

// 由 MoveMate 連接器 get_workout_details 於 2026-12-14 讀出之現況產生，勿手改數值；
// 課表調整經聊天指示後同步更新此檔與 Supabase。
export const SEED_TEMPLATES: Template[] = [
  {
    "slug": "chest-biceps",
    "title": "Chest & Biceps",
    "titleZh": "胸＋二頭",
    "movemateWorkoutId": "hbmham96y2utmltdvxlp0vd0",
    "exercises": [
      {
        "exerciseSlug": "dumbbell-incline-bench-press",
        "nameEn": "Dumbbell Incline Bench Press",
        "nameZh": "30度上斜啞鈴臥推",
        "category": "Compound",
        "notesZh": "30度上斜啞鈴臥推（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 120,
        "supersetGroup": null,
        "sortOrder": 0,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 40,
            "targetWeightLeftKg": 20,
            "targetWeightRightKg": 20,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 40,
            "targetWeightLeftKg": 20,
            "targetWeightRightKg": 20,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 40,
            "targetWeightLeftKg": 20,
            "targetWeightRightKg": 20,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 40,
            "targetWeightLeftKg": 20,
            "targetWeightRightKg": 20,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "machine-chest-press",
        "nameEn": "Machine Chest Press",
        "nameZh": "坐姿器械推胸",
        "category": "Compound",
        "notesZh": "坐姿器械推胸（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 90,
        "supersetGroup": null,
        "sortOrder": 1,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 50,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 37.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 37.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 37.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "pec-deck-fly",
        "nameEn": "Pec Deck Fly",
        "nameZh": "坐姿蝴蝶機夾胸",
        "category": "Isolation",
        "notesZh": "坐姿蝴蝶機夾胸（範例課表）",
        "tempo": "3-0-1-1",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 2,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "high-to-low-cable-fly",
        "nameEn": "High-to-Low Cable Fly",
        "nameZh": "高位滑輪夾胸",
        "category": "Isolation",
        "notesZh": "高位滑輪夾胸（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 3,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "dumbbell-one-arm-seated-preacher-curl",
        "nameEn": "Dumbbell One Arm Seated Preacher Curl",
        "nameZh": "單臂牧師椅啞鈴彎舉",
        "category": "Isolation",
        "notesZh": "單臂牧師椅啞鈴彎舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 4,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": 10,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 10,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 10,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 10,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-rope-hammer-curl",
        "nameEn": "Cable Rope Hammer Curl",
        "nameZh": "滑輪繩索錘式彎舉",
        "category": "Isolation",
        "notesZh": "滑輪繩索錘式彎舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 5,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "hanging-knee-raises",
        "nameEn": "Hanging Knee Raises",
        "nameZh": "懸垂屈膝捲腹",
        "category": "Isolation",
        "notesZh": "懸垂屈膝捲腹（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 6,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-pallof-press",
        "nameEn": "Cable Pallof Press",
        "nameZh": "滑輪抗旋轉推舉",
        "category": "Isolation",
        "notesZh": "滑輪抗旋轉推舉（範例課表）",
        "tempo": "2-0-1-1",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 7,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      }
    ]
  },
  {
    "slug": "back-triceps",
    "title": "Back & Triceps",
    "titleZh": "背＋三頭",
    "movemateWorkoutId": "budqzxpqyzqv8z4x3ithuibl",
    "exercises": [
      {
        "exerciseSlug": "lat-pulldown",
        "nameEn": "Lat Pulldown",
        "nameZh": "寬握滑輪下拉",
        "category": "Compound",
        "notesZh": "寬握滑輪下拉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 120,
        "supersetGroup": null,
        "sortOrder": 0,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 60,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 60,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 60,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 60,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "chest-supported-t-bar-row",
        "nameEn": "Chest-Supported T-Bar Row",
        "nameZh": "胸靠墊T槓划船",
        "category": "Compound",
        "notesZh": "胸靠墊T槓划船（範例課表）",
        "tempo": "3-0-1-1",
        "restSeconds": 90,
        "supersetGroup": null,
        "sortOrder": 1,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 37.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 27.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 27.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 27.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-seated-row",
        "nameEn": "Cable Seated Row",
        "nameZh": "坐姿窄距滑輪划船",
        "category": "Compound",
        "notesZh": "坐姿窄距滑輪划船（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 90,
        "supersetGroup": null,
        "sortOrder": 2,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "dumbbell-one-arm-row",
        "nameEn": "Dumbbell One Arm Row",
        "nameZh": "單臂啞鈴划船",
        "category": "Compound",
        "notesZh": "單臂啞鈴划船（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 3,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "incline-ez-bar-skull-crusher",
        "nameEn": "Incline EZ-Bar Skull Crusher",
        "nameZh": "上斜板EZ槓臂屈伸",
        "category": "Isolation",
        "notesZh": "上斜板EZ槓臂屈伸（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 75,
        "supersetGroup": null,
        "sortOrder": 4,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-rope-triceps-pushdown",
        "nameEn": "Cable Rope Triceps Pushdown",
        "nameZh": "滑輪繩索下壓",
        "category": "Isolation",
        "notesZh": "滑輪繩索下壓（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 5,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-standing-crunch",
        "nameEn": "Cable Standing Crunch",
        "nameZh": "跪姿滑輪捲腹",
        "category": "Isolation",
        "notesZh": "跪姿滑輪捲腹（範例課表）",
        "tempo": "2-0-1-1",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 6,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "hyperextension",
        "nameEn": "Hyperextension",
        "nameZh": "羅馬椅背伸展",
        "category": "Isolation",
        "notesZh": "羅馬椅背伸展（範例課表）",
        "tempo": "2-0-1-1",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 7,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      }
    ]
  },
  {
    "slug": "legs-knee-safe",
    "title": "Legs (Knee-Safe)",
    "titleZh": "腿（護膝）",
    "movemateWorkoutId": "dsnuei95g5zc2zka3onugbkf",
    "exercises": [
      {
        "exerciseSlug": "box-squat",
        "nameEn": "Box Squat",
        "nameZh": "寬站距箱式深蹲",
        "category": "Compound",
        "notesZh": "寬站距箱式深蹲（範例課表）",
        "tempo": "3-1-1-0",
        "restSeconds": 120,
        "supersetGroup": null,
        "sortOrder": 0,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 65,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 52.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 52.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 52.5,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "barbell-romanian-deadlift",
        "nameEn": "Barbell Romanian Deadlift",
        "nameZh": "羅馬尼亞硬舉",
        "category": "Compound",
        "notesZh": "羅馬尼亞硬舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 120,
        "supersetGroup": null,
        "sortOrder": 1,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 65,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 65,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 65,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 65,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "leg-press",
        "nameEn": "Leg Press",
        "nameZh": "高位寬距腿推舉",
        "category": "Compound",
        "notesZh": "高位寬距腿推舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 90,
        "supersetGroup": null,
        "sortOrder": 2,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": 120,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 120,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 120,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 120,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "seated-leg-curl",
        "nameEn": "Seated Leg Curl",
        "nameZh": "坐姿腿彎舉",
        "category": "Isolation",
        "notesZh": "坐姿腿彎舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 3,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "seated-leg-extension",
        "nameEn": "Seated Leg Extension",
        "nameZh": "短行程坐姿腿屈伸",
        "category": "Isolation",
        "notesZh": "短行程坐姿腿屈伸（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 4,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "lying-reverse-crunch",
        "nameEn": "Lying Reverse Crunch",
        "nameZh": "仰臥反向捲腹",
        "category": "Isolation",
        "notesZh": "仰臥反向捲腹（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 5,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "dead-bug",
        "nameEn": "Dead Bug",
        "nameZh": "死蟲式＋抗力球擠壓",
        "category": "Isolation",
        "notesZh": "死蟲式＋抗力球擠壓（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 6,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      }
    ]
  },
  {
    "slug": "shoulders-arms",
    "title": "Shoulders & Arms",
    "titleZh": "肩膀手臂",
    "movemateWorkoutId": "jjfj0v0086ln5mxvt2mnqcvt",
    "exercises": [
      {
        "exerciseSlug": "dumbbell-seated-shoulder-press",
        "nameEn": "Dumbbell Seated Shoulder Press",
        "nameZh": "坐姿啞鈴推舉",
        "category": "Compound",
        "notesZh": "坐姿啞鈴推舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 90,
        "supersetGroup": null,
        "sortOrder": 0,
        "sets": [
          {
            "targetReps": 8,
            "targetWeightKg": 28,
            "targetWeightLeftKg": 14,
            "targetWeightRightKg": 14,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 28,
            "targetWeightLeftKg": 14,
            "targetWeightRightKg": 14,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 28,
            "targetWeightLeftKg": 14,
            "targetWeightRightKg": 14,
            "targetDurationSec": null
          },
          {
            "targetReps": 8,
            "targetWeightKg": 28,
            "targetWeightLeftKg": 14,
            "targetWeightRightKg": 14,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "dumbbell-lateral-raises",
        "nameEn": "Dumbbell Lateral Raises",
        "nameZh": "啞鈴側平舉",
        "category": "Isolation",
        "notesZh": "啞鈴側平舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 1,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "chest-supported-rear-delt-fly",
        "nameEn": "Chest-Supported Rear Delt Fly",
        "nameZh": "俯臥上斜椅啞鈴飛鳥",
        "category": "Isolation",
        "notesZh": "俯臥上斜椅啞鈴飛鳥（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 2,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-rope-face-pull",
        "nameEn": "Cable Rope Face Pull",
        "nameZh": "滑輪面拉",
        "category": "Isolation",
        "notesZh": "滑輪面拉（範例課表）",
        "tempo": "3-0-1-2",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 3,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "incline-db-curl",
        "nameEn": "Incline DB Curl",
        "nameZh": "上斜啞鈴彎舉",
        "category": "Isolation",
        "notesZh": "上斜啞鈴彎舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 75,
        "supersetGroup": "A",
        "sortOrder": 4,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": 24,
            "targetWeightLeftKg": 12,
            "targetWeightRightKg": 12,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 24,
            "targetWeightLeftKg": 12,
            "targetWeightRightKg": 12,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 24,
            "targetWeightLeftKg": 12,
            "targetWeightRightKg": 12,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": 24,
            "targetWeightLeftKg": 12,
            "targetWeightRightKg": 12,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-overhead-extension-rope",
        "nameEn": "Cable Overhead Extension (Rope)",
        "nameZh": "滑輪過頭臂屈伸",
        "category": "Isolation",
        "notesZh": "滑輪過頭臂屈伸（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 75,
        "supersetGroup": "A",
        "sortOrder": 5,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": 20,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "ab-wheel-rollout",
        "nameEn": "Ab Wheel Rollout",
        "nameZh": "跪姿健腹輪",
        "category": "Isolation",
        "notesZh": "跪姿健腹輪（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 6,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "dumbbell-russian-twist",
        "nameEn": "Dumbbell Russian Twist",
        "nameZh": "俄羅斯轉體",
        "category": "Isolation",
        "notesZh": "俄羅斯轉體（範例課表）",
        "tempo": "2-0-1-0",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 7,
        "sets": [
          {
            "targetReps": 20,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 20,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 20,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      }
    ]
  },
  {
    "slug": "weak-points",
    "title": "Weak Points",
    "titleZh": "Weak Points",
    "movemateWorkoutId": "hha95urlruyufc7jwl7q0hnb",
    "exercises": [
      {
        "exerciseSlug": "low-to-high-cable-fly",
        "nameEn": "Low to High Cable Fly",
        "nameZh": "低位滑輪上斜夾胸",
        "category": "Isolation",
        "notesZh": "低位滑輪上斜夾胸（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 0,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "straight-arm-pulldown",
        "nameEn": "Straight-Arm Pulldown",
        "nameZh": "器械直臂下壓",
        "category": "Isolation",
        "notesZh": "器械直臂下壓（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 1,
        "sets": [
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 12,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "cable-lateral-raise",
        "nameEn": "Cable Lateral Raise",
        "nameZh": "單臂滑輪側平舉",
        "category": "Isolation",
        "notesZh": "單臂滑輪側平舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 2,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "single-leg-romanian-deadlift-dumbbell",
        "nameEn": "Single Leg Romanian Deadlift (Dumbbell)",
        "nameZh": "單腿羅馬尼亞硬舉",
        "category": "Compound",
        "notesZh": "單腿羅馬尼亞硬舉（範例課表）",
        "tempo": "3-0-1-0",
        "restSeconds": 75,
        "supersetGroup": null,
        "sortOrder": 3,
        "sets": [
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 10,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "machine-seated-calf-raise",
        "nameEn": "Machine Seated Calf Raise",
        "nameZh": "坐姿提踵",
        "category": "Isolation",
        "notesZh": "坐姿提踵（範例課表）",
        "tempo": "2-2-1-0",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 4,
        "sets": [
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 15,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "bicycle-crunches",
        "nameEn": "Bicycle Crunches",
        "nameZh": "仰臥單車捲腹",
        "category": "Isolation",
        "notesZh": "仰臥單車捲腹（範例課表）",
        "tempo": "2-0-2-0",
        "restSeconds": 60,
        "supersetGroup": null,
        "sortOrder": 5,
        "sets": [
          {
            "targetReps": 24,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 24,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 24,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          },
          {
            "targetReps": 24,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": null
          }
        ]
      },
      {
        "exerciseSlug": "rkc-plank",
        "nameEn": "RKC Plank",
        "nameZh": "RKC強力棒式支撐",
        "category": "Isolation",
        "notesZh": "RKC強力棒式支撐（範例課表）",
        "tempo": "",
        "restSeconds": 45,
        "supersetGroup": null,
        "sortOrder": 6,
        "sets": [
          {
            "targetReps": null,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": 40
          },
          {
            "targetReps": null,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": 40
          },
          {
            "targetReps": null,
            "targetWeightKg": null,
            "targetWeightLeftKg": null,
            "targetWeightRightKg": null,
            "targetDurationSec": 40
          }
        ]
      }
    ]
  }
];


/** 課表外備選動作（換動作清單用，不屬於任何模板） */
export const EXTRA_EXERCISES: TemplateExercise[] = [
  {
    exerciseSlug: 'machine-crunch',
    nameEn: 'Machine Crunch',
    nameZh: '器械捲腹',
    category: 'Core',
    notesZh: '器械捲腹｜2026-12-13 續練替代健腹輪使用，60kg',
    tempo: '',
    restSeconds: 60,
    supersetGroup: null,
    sortOrder: 999,
    sets: Array.from({ length: 4 }, () => ({
      targetReps: 12,
      targetWeightKg: 60,
      targetWeightLeftKg: null,
      targetWeightRightKg: null,
      targetDurationSec: null,
    })),
  },
];
