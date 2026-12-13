/**
 * Pure evaluation function for conditional branching dependencies.
 *
 * @param {Object} question - The question item being evaluated
 * @param {Object} formValues - Current form values key-value map (e.g. { q_65: 'Y' })
 * @param {Array} allQuestions - All question items in the questionnaire
 * @returns {boolean} True if the question should be visible, false otherwise
 */
export function evaluateBranchingCondition(question, formValues, allQuestions) {
  if (!question.dependencies || question.dependencies.length === 0) {
    return true
  }

  const results = question.dependencies.map((dep) => {
    // Find parent question item by item ID or question code
    const parentQuestion = allQuestions.find(
      (q) => q.id === dep.depends_on_item_id || (dep.depends_on_question_code && q.code === dep.depends_on_question_code)
    )

    if (!parentQuestion) {
      return true
    }

    const rawParentAnswer = formValues[`q_${parentQuestion.id}`]

    // If parent question has not been answered yet, condition cannot be satisfied for SHOW
    if (rawParentAnswer === undefined || rawParentAnswer === null || rawParentAnswer === '') {
      return dep.action !== 'SHOW'
    }

    // Resolve option ID -> option.value when radio inputs store option.id
    const matchedOption = Array.isArray(parentQuestion.options)
      ? parentQuestion.options.find((opt) => String(opt.id) === String(rawParentAnswer))
      : null
    const parentAnswer = matchedOption ? matchedOption.value : rawParentAnswer

    const triggerValues = Array.isArray(dep.trigger_values)
      ? dep.trigger_values.map((v) => String(v).toUpperCase().trim())
      : [String(dep.trigger_values).toUpperCase().trim()]

    const normalizedAnswer = String(parentAnswer).toUpperCase().trim()

    let conditionMet = false
    switch (dep.operator) {
      case 'EQUALS':
      case 'IN':
        conditionMet = triggerValues.includes(normalizedAnswer)
        break
      case 'NOT_EQUALS':
      case 'NOT_IN':
        conditionMet = !triggerValues.includes(normalizedAnswer)
        break
      case 'GREATER_THAN':
        conditionMet = Number(normalizedAnswer) > Number(triggerValues[0])
        break
      case 'LESS_THAN':
        conditionMet = Number(normalizedAnswer) < Number(triggerValues[0])
        break
      default:
        conditionMet = triggerValues.includes(normalizedAnswer)
        break
    }

    if (dep.action === 'SHOW') {
      return conditionMet
    }
    if (dep.action === 'HIDE') {
      return !conditionMet
    }

    return true
  })

  const logicGroup = question.dependencies[0]?.logic_group || 'AND'
  return logicGroup === 'OR' ? results.some(Boolean) : results.every(Boolean)
}
