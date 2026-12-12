# Trackerly MyFitnessPal Feature Parity Tracker

Last reviewed: 2026-07-25

This document tracks a full MyFitnessPal-style feature set for Trackerly, including free, Premium, and Premium+ capabilities. It is a product and engineering tracker, not a clone spec. We should implement comparable nutrition-tracking workflows while keeping Trackerly's own UX, branding, data model, copy, and visual design.

## Source References

- MyFitnessPal free feature overview: https://support.myfitnesspal.com/hc/en-us/articles/15457546881805-What-is-included-in-the-free-version
- Free vs Premium vs Premium+ comparison: https://support.myfitnesspal.com/hc/en-us/articles/34889191368077-What-s-the-difference-between-Free-Premium-and-Premium
- Premium features: https://support.myfitnesspal.com/hc/en-us/articles/360032625951-What-are-the-features-of-MyFitnessPal-Premium
- Meal Scan FAQ: https://support.myfitnesspal.com/hc/en-us/articles/360045761612-Meal-Scan-FAQ
- Meal Planner: https://support.myfitnesspal.com/hc/en-us/articles/34347103172877-Meal-Planner
- Today tab changes: https://support.myfitnesspal.com/hc/en-us/articles/39985611667341-Introducing-the-brand-new-Today-tab

## Current Trackerly Baseline

| Area | Current status | Notes |
| --- | --- | --- |
| Authentication | Partial | Signup/signin routes exist. Token handling exists, but auth/session ownership needs hardening before multi-user data. |
| Manual food logging | Partial | `FoodEntryScreen` posts food entries with calories, macros, micronutrients, allergen/diet fields, barcode, photo URL, and notes. |
| Food history | Partial | `agenda` loads `/food-entries/` and groups entries by date. |
| Barcode scanning | Partial | Frontend scanner and Open Food Facts lookup exist; backend persistence is basic. |
| Natural-language food parsing | Partial | `/analyze-food-sentence/` exists with local parser/ML fallback behavior. |
| Profile | Partial | Basic profile/edit screens exist; goal storage is not complete. |
| Hosted backend/database | Partial | Vercel backend and Neon Postgres are deployed; schema needs to evolve for full feature parity. |
| Premium/payment model | Not started | No subscriptions, entitlements, billing, or feature gates yet. |

## Product Tiers

| Tier | Goal | Implementation stance |
| --- | --- | --- |
| Free | Strong daily food, exercise, measurement, macro, recipe, and sharing basics. | Build first. These features make the app usable. |
| Premium | Faster logging, deeper nutrition insights, custom goals, exports, fasting, routines, and advanced dashboarding. | Build after the core data model is stable. Gate with entitlements only after the UX works. |
| Premium+ | Meal planning, grocery lists, meal prep workflows, diet preferences, and grocery service handoff. | Build as a planning module; third-party grocery delivery can start as export/deep-link before full integrations. |

## Status Legend

- `[ ]` Not started
- `[~]` Partial / existing work needs expansion
- `[x]` Complete enough for parity
- `[risk]` Needs vendor/API, privacy, legal, or platform review

## Foundation Work

### Auth, User Ownership, And Security

- `[~]` Persist user accounts with unique email/username constraints.
- `[ ]` Add password hashing with a slow password hash such as Argon2 or bcrypt instead of SHA-256.
- `[ ]` Add authenticated user dependency on backend routes.
- `[ ]` Scope food entries, goals, measurements, recipes, meals, plans, and integrations to the signed-in user.
- `[ ]` Add token refresh/session expiration behavior.
- `[ ]` Add forgot-password email flow with one-time reset tokens.
- `[ ]` Add account deletion and data export/delete support.
- `[ ]` Add audit-safe logging so secrets, passwords, and hashes never appear in logs.

Acceptance criteria:
- A signed-in user can only see and mutate their own data.
- Expired/invalid tokens produce consistent `401` JSON errors.
- Signup/signin never return password hashes or plaintext secrets.

### Data Model And Migrations

- `[~]` Food entries table exists.
- `[ ]` Add users constraints and indexes.
- `[ ]` Add meal slots: breakfast, lunch, dinner, snacks, custom meal names.
- `[ ]` Add serving/portion units with gram conversion.
- `[ ]` Add foods table for custom and imported foods.
- `[ ]` Add recipes, recipe ingredients, recipe servings, and recipe nutrition rollups.
- `[ ]` Add saved meals/templates with reusable food groups.
- `[ ]` Add exercise entries and workout routines.
- `[ ]` Add body measurements: weight, body fat, waist, custom measurements.
- `[ ]` Add goals by date range and by weekday.
- `[ ]` Add diary privacy settings and share keys.
- `[ ]` Add subscription/entitlement tables.
- `[ ]` Add meal plans, planned meals, grocery items, and prep tasks.
- `[ ]` Add integration connections and sync cursors.

Acceptance criteria:
- All user-owned rows include `user_id`.
- Common diary queries are indexed by `user_id`, date, and meal.
- Migrations can run locally and on hosted Postgres without data loss.

### Frontend Navigation And App Shell

- `[~]` Basic stack navigation exists.
- `[ ]` Add authenticated app shell with Today, Diary, Log, Progress, Plans, Profile tabs.
- `[ ]` Add persistent quick-add action for food, exercise, water, weight, barcode, photo, and voice.
- `[ ]` Add loading, empty, error, and offline states for each major screen.
- `[ ]` Add responsive web layout for Vercel deployment.

Acceptance criteria:
- First screen after login is a Today/Diary view, not a landing page.
- All major workflows are reachable in two taps or less from the main app shell.

## Free Feature Parity

### Food Logging

- `[~]` Manual food entry form.
- `[~]` Date-based food history.
- `[ ]` Meal-based diary sections.
- `[ ]` Search food database by name.
- `[ ]` Recent foods list.
- `[ ]` Frequent foods list.
- `[ ]` Copy food or full meal from another day.
- `[ ]` Multi-serving and fractional serving support.
- `[ ]` Edit/delete logged foods.
- `[ ]` Save food as favorite.
- `[ ]` Quick add calories.
- `[ ]` Water logging.

Backend work:
- `GET /foods/search`
- `POST /diary/entries`
- `PATCH /diary/entries/{id}`
- `DELETE /diary/entries/{id}`
- `GET /diary?date=YYYY-MM-DD`
- `POST /water-entries`

Frontend work:
- Today diary grouped by meal.
- Add Food search flow.
- Entry detail/edit sheet.
- Recent/frequent/favorites picker.
- Water habit control.

Acceptance criteria:
- A user can log, edit, delete, and copy food entries by meal and date.
- Daily totals update immediately after mutation.

### Exercise Logging

- `[ ]` Cardio exercise entries.
- `[ ]` Strength exercise entries.
- `[ ]` Workout routine entries.
- `[ ]` Exercise calorie estimates.
- `[ ]` Exercise notes and duration.
- `[ ]` Exercise history and repeat logging.

Backend work:
- Exercise catalog table.
- Exercise entries table.
- Calorie estimate service based on duration, weight, and MET values.

Frontend work:
- Exercise search.
- Cardio entry form.
- Strength sets/reps/weight form.
- Exercise history in Today and Progress.

Acceptance criteria:
- Exercise appears in daily diary totals.
- User can configure whether exercise calories affect remaining calorie goals.

### Weight, Measurements, And Progress

- `[ ]` Weight logging.
- `[ ]` Measurement logging.
- `[ ]` Progress chart by metric.
- `[ ]` Daily, weekly, monthly, and custom date ranges.
- `[ ]` Goal progress summary.
- `[ ]` Progress photo support.

Backend work:
- Measurement definitions.
- Measurement entries.
- Progress photo storage integration.

Frontend work:
- Progress tab.
- Add measurement sheet.
- Charts for weight, calories, macros, nutrients, exercise, fasting, and water.

Acceptance criteria:
- A user can track weight and at least one custom measurement over time.
- Charts can switch metric and date range without losing context.

### Custom Foods, Meals, And Recipes

- `[ ]` Create custom food.
- `[ ]` Edit custom food.
- `[ ]` Save reusable meal with multiple foods.
- `[ ]` Create recipe manually.
- `[ ]` Add recipe from a URL.
- `[ ]` Bulk ingredient import.
- `[ ]` Recipe serving calculator.
- `[ ]` Recipe nutrition rollup.
- `[ ]` Recipe photo and directions.

Backend work:
- Custom foods CRUD.
- Meals/templates CRUD.
- Recipes CRUD.
- Recipe ingredient matching service.
- URL recipe parser.

Frontend work:
- My Foods, My Meals, Recipes section.
- Recipe builder.
- Ingredient review and match correction flow.

Acceptance criteria:
- Recipes can be logged as a serving size and update nutrition totals correctly.
- Users can reuse a saved meal from the diary.

### Nutrition Views

- `[~]` Food entry stores calories/macros/micronutrients.
- `[ ]` Food detail nutrition label.
- `[ ]` Daily nutrient totals.
- `[ ]` Weekly nutrient totals.
- `[ ]` Macro pie or ratio view.
- `[ ]` Nutrient goal vs consumed vs remaining.
- `[ ]` Food-level nutrient contribution list.

Backend work:
- Daily aggregate endpoint.
- Weekly aggregate endpoint.
- Nutrient normalization map.

Frontend work:
- Nutrition screen with Calories, Nutrients, Macros tabs.
- Per-food nutrition detail.

Acceptance criteria:
- Calories, carbs, fat, protein, sodium, sugar, fiber, cholesterol, and selected micronutrients are visible at food and daily levels.

### Goal Customization

- `[ ]` Calorie goal setup.
- `[ ]` Macro goals by percentage.
- `[ ]` Goal onboarding based on height, weight, activity level, goal direction, and rate.
- `[ ]` Manual override of calorie/macro goals.
- `[ ]` Goal history/effective dates.

Backend work:
- User profile health fields.
- Goal calculation service.
- Goal versions table.

Frontend work:
- Goal onboarding.
- Goals settings screen.
- Today progress cards.

Acceptance criteria:
- User can set calorie and macro goals and see remaining totals in the diary.

### Diary Sharing

- `[ ]` Diary privacy: private, friends, public, locked link/key.
- `[ ]` Shareable diary URL.
- `[ ]` Friend/user diary viewer.
- `[ ]` Read-only public diary rendering.

Backend work:
- Diary sharing settings.
- Public share token route.
- Friend relationship model if we support friends.

Frontend work:
- Privacy settings.
- Shared diary view.

Acceptance criteria:
- A user can produce a read-only diary view without exposing private account controls.

### Partner Apps And Devices

- `[risk]` Apple Health integration.
- `[risk]` Google Fit / Health Connect integration.
- `[risk]` Fitbit integration.
- `[risk]` Garmin or other wearable integration.
- `[ ]` Manual import fallback.
- `[ ]` Sync status and disconnect UI.

Backend work:
- Integration connection records.
- OAuth token storage.
- Sync jobs/cursors.

Frontend work:
- Apps & Devices screen.
- Connect/disconnect states.
- Sync conflict messaging.

Acceptance criteria:
- At least one health integration can read steps, exercise, or weight and reconcile it into the diary/progress model.

### Printable Reports

- `[ ]` Web report route.
- `[ ]` Date range picker.
- `[ ]` Food diary report.
- `[ ]` Exercise report.
- `[ ]` Progress report.
- `[ ]` Browser print styles.

Backend work:
- Report aggregate endpoints.

Frontend work:
- Web-only report pages with print CSS.

Acceptance criteria:
- User can produce a readable browser printout for a selected date range.

## Premium Feature Parity

### Ad-Free Experience

- `[ ]` Add entitlement framework even if ads are not initially present.
- `[ ]` Define ad surfaces if free tier ever includes ads.
- `[ ]` Hide ad surfaces for premium users.

Acceptance criteria:
- Premium entitlement can toggle monetized UI surfaces without changing business logic.

### Macros By Gram

- `[ ]` Allow macro goals by grams.
- `[ ]` Preserve percentage-based goals.
- `[ ]` Convert between grams and calories.
- `[ ]` Validate macro totals against calorie goal.

Acceptance criteria:
- User can choose grams or percentages and see consistent remaining totals.

### Food Analysis

- `[ ]` Best/worst foods by selected nutrient.
- `[ ]` Foods contributing most calories.
- `[ ]` Foods contributing most sodium, sugar, saturated fat, fiber, protein, and other nutrients.
- `[ ]` Positive and negative insight cards.
- `[ ]` Time-range comparison.

Backend work:
- Analysis aggregate queries.
- Ranking endpoint.

Frontend work:
- Insights screen.
- Food contribution cards.

Acceptance criteria:
- User can answer which logged foods help or hurt a selected goal over a time range.

### Quick-Add Macros

- `[ ]` Quick add calories, carbs, fat, and protein.
- `[ ]` Optional meal and timestamp.
- `[ ]` Convert quick-add entries into full food entries later.

Acceptance criteria:
- User can add macro totals without selecting a food database item.

### Different Goals By Day

- `[ ]` Weekday-specific calorie goals.
- `[ ]` Weekday-specific macro goals.
- `[ ]` Effective date handling.
- `[ ]` Goal preview calendar.

Acceptance criteria:
- Monday can have different calorie/macronutrient goals than Saturday without duplicate profile setup.

### Exercise Calorie Settings

- `[ ]` Toggle exercise calories affecting daily calorie goal.
- `[ ]` Toggle exercise calories affecting macros.
- `[ ]` Per-user default.
- `[ ]` Per-entry override.

Acceptance criteria:
- Diary clearly separates base goal, exercise adjustment, consumed, and remaining.

### Home Screen / Today Dashboard

- `[~]` Landing/dashboard screen exists.
- `[ ]` Today-first authenticated dashboard.
- `[ ]` Calorie remaining card.
- `[ ]` Macro progress.
- `[ ]` Meal sections.
- `[ ]` Healthy habits: water, exercise, steps.
- `[ ]` Logging streaks.
- `[ ]` Daily digest summary.

Acceptance criteria:
- Today screen gives a complete at-a-glance view of calories, macros, meals, habits, and streaks.

### Priority Support

- `[ ]` Add support contact form.
- `[ ]` Include account, app version, platform, and recent error context.
- `[ ]` Mark tickets from premium users as priority in the support backend or email subject.

Acceptance criteria:
- Premium users have a differentiated support path.

### Data Export

- `[ ]` Export food diary data.
- `[ ]` Export meal-level nutrition details.
- `[ ]` Export exercise history.
- `[ ]` Export measurement/progress history.
- `[ ]` CSV export.
- `[ ]` JSON export.
- `[ ]` Email/download delivery.

Acceptance criteria:
- User can request and download a complete export for a selected date range.

### Macros By Meal

- `[ ]` Meal-level macro aggregate.
- `[ ]` Meal-level macro chart.
- `[ ]` Meal comparison across the day.

Acceptance criteria:
- Breakfast, lunch, dinner, snacks, and custom meals each show calories and macro breakdown.

### Calorie Goals By Meal

- `[ ]` Assign calorie goal per meal.
- `[ ]` Percent allocation helper.
- `[ ]` Custom meal targets by weekday.

Acceptance criteria:
- Diary shows consumed vs target calories for each meal.

### Unlimited Daily Digests

- `[ ]` Daily nutrition summary.
- `[ ]` Historical digest archive.
- `[ ]` Generate digest on demand for any date.
- `[ ]` Weekly summary digest.

Acceptance criteria:
- User can view a saved or generated summary for any logged day.

### Food Timestamps

- `[ ]` Timestamp every food entry.
- `[ ]` Show time in diary.
- `[ ]` Sort within meal by time.
- `[ ]` Time-based nutrition charts.

Acceptance criteria:
- User can track when food was eaten, not only the date and meal.

### Recipe Discovery

- `[ ]` Search/discover recipes.
- `[ ]` Filter by calories, macros, allergens, diet tags, cuisine, prep time, and ingredients.
- `[ ]` Save discovered recipe.
- `[ ]` Log recipe serving.

Acceptance criteria:
- User can find a recipe matching goals and log it without manual nutrition entry.

### Workout Routines

- `[ ]` Build reusable workout routine.
- `[ ]` Exercise sets/reps/weight/rest.
- `[ ]` Log routine completion.
- `[ ]` Routine history and progression.

Acceptance criteria:
- User can create a routine once and reuse it as a logged workout.

### Net Carbs

- `[ ]` Store fiber and sugar alcohols where available.
- `[ ]` Calculate net carbs with user-visible formula.
- `[ ]` Show net carbs in diary, nutrition, and goals.

Acceptance criteria:
- Low-carb users can set and track net-carb goals separately from total carbs.

### Meal Scan

- `[ ]` Camera/photo upload flow.
- `[ ]` Image recognition service.
- `[ ]` Multiple food suggestions from one image.
- `[ ]` Portion estimate review.
- `[ ]` Manual correction before logging.
- `[ ]` Feedback loop for bad recognition.
- `[risk]` Model/provider selection, cost, and privacy review.

Implementation options:
- Start with an AI vision endpoint that returns candidate food names, portions, and confidence.
- Match candidates to our food database before logging.
- Require user confirmation before entries are saved.

Acceptance criteria:
- User can photograph a meal, review detected foods and portions, correct them, and save entries to a diary meal.

### Barcode Scanner

- `[~]` Camera scanner and Open Food Facts lookup exist.
- `[ ]` Save barcode lookup to diary.
- `[ ]` Cache barcode products locally/backend.
- `[ ]` Let users correct product nutrition.
- `[ ]` Add not-found product creation.
- `[ ]` Track verified vs user-submitted data.

Acceptance criteria:
- Scanned packaged foods can be logged with serving size and nutrients, even if not found initially.

### Voice Logging

- `[ ]` Voice recording UI.
- `[ ]` Speech-to-text.
- `[ ]` Food parsing from transcript.
- `[ ]` Confirmation screen.
- `[ ]` Error correction and retry.

Acceptance criteria:
- User can say a meal, review parsed items, and save them.

### Intermittent Fasting

- `[ ]` Fasting plan setup.
- `[ ]` Start/stop fast timer.
- `[ ]` Fasting history.
- `[ ]` Reminders/notifications.
- `[ ]` Fasting progress in Today view.

Acceptance criteria:
- User can run and review fasting windows independently of food logging.

### Multi-Day Logging

- `[ ]` Select multiple dates when logging food/meal/recipe.
- `[ ]` Copy entries across date range.
- `[ ]` Bulk edit/delete.

Acceptance criteria:
- User can log a recurring meal across multiple days in one flow.

### Sync Individual Food Names To Fitbit

- `[risk]` Confirm current Fitbit API capability and policy.
- `[ ]` Store per-food names in sync payload mapping.
- `[ ]` User setting for granular vs summary sync.
- `[ ]` Retry and conflict handling.

Acceptance criteria:
- When supported by Fitbit APIs, synced food data preserves item-level names instead of only summary calories.

## Premium+ Feature Parity

### Meal Plan Builder

- `[ ]` Meal plan onboarding questionnaire.
- `[ ]` Goal-aware meal plan generation.
- `[ ]` Diet preference support.
- `[ ]` Allergy/restriction/dislike exclusions.
- `[ ]` Cuisine preferences.
- `[ ]` Budget and cooking-time preferences.
- `[ ]` 2-15 day plan generation.
- `[ ]` Meal replacement/regeneration.
- `[ ]` One-tap log planned meal to diary.

Backend work:
- Meal plan generation service.
- Planned meal/recipe tables.
- Nutrition target constraints.

Frontend work:
- Plan tab.
- Meal plan onboarding.
- Plan calendar.
- Meal detail and log action.

Acceptance criteria:
- User can generate a multi-day meal plan that respects dietary constraints and can log planned meals to the diary.

### Meal Prep Mode

- `[ ]` Batch prep task list.
- `[ ]` Group ingredients by prep step.
- `[ ]` Cooking schedule.
- `[ ]` Leftover/reuse handling.
- `[ ]` Mark prep tasks complete.

Acceptance criteria:
- User can turn a meal plan into a prep checklist organized by cooking session.

### Diet Preferences

- `[ ]` Dietary pattern selection: balanced, high protein, low carb, vegetarian, vegan, pescatarian, keto-style, Mediterranean-style, custom.
- `[ ]` Allergies and intolerances.
- `[ ]` Disliked ingredients.
- `[ ]` Cuisine preferences.
- `[ ]` Budget level.
- `[ ]` Cooking skill/time.

Acceptance criteria:
- Preferences affect generated meal plans, recipe discovery, and food suggestions.

### Grocery Lists And Grocery Shopping Services

- `[ ]` Generate grocery list from meal plan.
- `[ ]` Combine duplicate ingredients.
- `[ ]` Unit conversion and aisle grouping.
- `[ ]` Check off purchased items.
- `[ ]` Export list as text/CSV.
- `[risk]` Instacart/Walmart/Kroger/Amazon Fresh/Whole Foods integrations or deep links.
- `[ ]` Store-level availability fallback.

Acceptance criteria:
- User can generate and use a grocery list from a meal plan without requiring a third-party integration.

## Cross-Cutting Requirements

### Search And Food Database

- `[ ]` Decide primary food data source strategy: Open Food Facts, USDA FoodData Central, user-generated foods, or hybrid.
- `[ ]` Normalize nutrients, units, serving sizes, brands, barcodes, and verification state.
- `[ ]` Add fast search endpoint and indexes.
- `[ ]` Add food detail page with source attribution.
- `[ ]` Add correction workflow.

### Notifications

- `[ ]` Meal reminders.
- `[ ]` Weigh-in reminders.
- `[ ]` Water reminders.
- `[ ]` Fasting start/end reminders.
- `[ ]` Meal prep reminders.

### Offline And Sync

- `[ ]` Local pending-entry queue.
- `[ ]` Offline diary viewing.
- `[ ]` Conflict resolution after reconnect.
- `[ ]` Retry failed writes.

### Privacy, Compliance, And Trust

- `[ ]` Privacy policy and terms.
- `[ ]` Data export/delete controls.
- `[ ]` Sensitive health data notice.
- `[ ]` Third-party integration consent screens.
- `[ ]` Image and voice retention policy.
- `[ ]` AI result disclaimer for meal scan and voice parsing.

### Subscriptions And Entitlements

- `[ ]` Choose billing provider.
- `[ ]` Subscription plans: Free, Premium, Premium+.
- `[ ]` Feature entitlement checks on backend.
- `[ ]` Feature gates in frontend.
- `[ ]` Upgrade/downgrade/cancel flow.
- `[ ]` Webhook handling for billing state.

## Suggested Build Order

1. Stabilize auth, user ownership, and schema migrations.
2. Finish the free food diary: meals, edit/delete, search, recent/frequent, daily totals.
3. Add goals, progress, measurements, water, and exercise.
4. Add custom foods, meals, recipes, and nutrition views.
5. Add Premium nutrition controls: macro grams, goals by day, meal goals, timestamps, exports, insights.
6. Add faster logging: barcode persistence, voice logging, meal scan.
7. Add fasting, workout routines, and device integrations.
8. Add Premium+ meal planning, grocery lists, and meal prep.
9. Add subscriptions, entitlements, support tiers, and production privacy/compliance flows.

## Immediate Next Implementation Slice

- `[ ]` Backend: add `user_id` ownership to food entries and require auth on food routes.
- `[ ]` Backend: add migrations for meal slots, timestamps, and diary entry edit/delete.
- `[ ]` Frontend: replace the current landing-after-login with a Today diary screen.
- `[ ]` Frontend: add meal sections and daily calorie/macro totals.
- `[ ]` Frontend: wire barcode scan result directly into the save-to-diary flow.
- `[ ]` QA: add an end-to-end test for signup, signin, create food entry, view Today, edit entry, delete entry.

