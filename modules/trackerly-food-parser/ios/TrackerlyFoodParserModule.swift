import ExpoModulesCore
import Foundation

#if canImport(FoundationModels)
import FoundationModels

@Generable
private struct ParsedMealInput {
  @Guide(description: "A concise name for the food or drink. Preserve all foods, preparation details, brands, and additions the person mentions. Do not add anything they did not say.")
  var foodName: String

  @Guide(description: "The portion amount explicitly stated. Use 1 if no amount was stated. Do not guess.")
  var portionAmount: String

  @Guide(description: "The portion unit stated or implied, such as serving, slice, cup, bowl, or drink. Use serving if no unit is clear.")
  var portionUnit: String

  @Guide(description: "Use exactly Food or Drink.")
  var category: String

  @Guide(description: "Estimate total calories (kcal) for the stated portion. Use realistic food-composition values and do not claim label-level precision.")
  var calories: Double

  @Guide(description: "Estimate grams of carbohydrates in the stated portion.")
  var carbohydrates: Double

  @Guide(description: "Estimate grams of protein in the stated portion.")
  var proteins: Double

  @Guide(description: "Estimate grams of total fat in the stated portion.")
  var fats: Double
}
#endif

public class TrackerlyFoodParserModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TrackerlyFoodParser")

    AsyncFunction("isAvailable") { () -> Bool in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        return SystemLanguageModel.default.isAvailable
      }
      #endif
      return false
    }

    AsyncFunction("parseMeal") { (sentence: String) async throws -> [String: Any] in
      let input = sentence.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !input.isEmpty else {
        throw NSError(
          domain: "TrackerlyFoodParser",
          code: 1,
          userInfo: [NSLocalizedDescriptionKey: "Enter a food or drink first."]
        )
      }

      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        guard SystemLanguageModel.default.isAvailable else {
          throw NSError(
            domain: "TrackerlyFoodParser",
            code: 2,
            userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence is not available on this device yet."]
          )
        }

        let session = LanguageModelSession(instructions: """
          Extract food-entry details from one meal description and estimate its calories and macronutrients.
          Preserve the person's food choices, preparation, brand, restaurant, and additions. Never invent a food or portion.
          If the person lists several components of one meal, include them all in foodName and estimate the combined nutrition.
          If no portion is stated, use 1 serving and estimate nutrition for a typical single serving. All nutrition values
          are estimates, not label facts. Return nonnegative numeric amounts for calories, carbohydrates, proteins, and fats.
          """)
        let response = try await session.respond(to: input, generating: ParsedMealInput.self)
        let parsed = response.content
        return [
          "foodName": parsed.foodName,
          "portionAmount": parsed.portionAmount,
          "portionUnit": parsed.portionUnit,
          "category": parsed.category.lowercased() == "drink" ? "Drink" : "Food",
          "calories": parsed.calories,
          "carbohydrates": parsed.carbohydrates,
          "proteins": parsed.proteins,
          "fats": parsed.fats,
        ]
      }
      #endif

      throw NSError(
        domain: "TrackerlyFoodParser",
        code: 3,
        userInfo: [NSLocalizedDescriptionKey: "Apple Foundation Models requires iOS 26 or later."]
      )
    }
  }
}
