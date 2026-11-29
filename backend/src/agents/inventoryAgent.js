/**
 * Phase 4 — Inventory Intelligence Agent
 *
 * Evaluates structured inventory data using hard-coded safety rules.
 * Does NOT call FastAPI or any external ML service.
 * Generates INVENTORY_REPLENISHMENT and EXPIRY_MITIGATION recommendations.
 */

const config = require('../config');
const { runAgent } = require('./core/agentRunner');
const { evaluateInventoryItem } = require('./core/rules');
const {
  buildInventoryReplenishmentRec,
  buildExpiryMitigationRec,
  buildMonitoringRec,
} = require('./core/recommender');

const AGENT_NAME = 'InventoryIntelligenceAgent';
const AGENT_VERSION = config.AGENT_VERSION || '1.0.0';

/**
 * Run the Inventory Intelligence Agent.
 *
 * @param {object} params
 * @param {string} params.request_id
 * @param {object[]} params.inventory  - Array of inventory items
 * @returns {Promise<object>} AgentRun result
 */
async function run({ request_id, hospital_id = 'default', inventory = [] }) {
  return runAgent({
    agent_name: AGENT_NAME,
    agent_version: AGENT_VERSION,
    request_type: 'inventory_check',
    request_id,
    hospital_id,
    input_references: {
      inventory_items_evaluated: inventory.length,
      item_summary: inventory.map((i) => `${i.blood_group}/${i.component}`),
    },
    run: async (context) => {
      const recommendations = [];
      const observations = [];
      const rules_evaluated = [];

      if (!Array.isArray(inventory) || inventory.length === 0) {
        observations.push('No inventory data provided — skipping inventory evaluation.');
        return {
          recommendations,
          observations,
          rules_evaluated,
          tools_called: [],
          model_calls: [],
          confidence: 1.0,
          uncertainty: ['No inventory data provided'],
        };
      }

      for (const item of inventory) {
        const ruleResults = evaluateInventoryItem(item);

        for (const rule of ruleResults) {
          rules_evaluated.push({ rule_id: rule.rule_id, triggered: rule.triggered, item: `${item.blood_group}/${item.component}` });

          if (!rule.triggered) continue;

          const isExpiry = rule.rule_id === 'INV-004' || rule.rule_id === 'INV-005';

          if (isExpiry) {
            recommendations.push(
              buildExpiryMitigationRec({
                request_id,
                agent_run_id: context.agent_run_id,
                agent_name: AGENT_NAME,
                agent_version: AGENT_VERSION,
                item,
                rule,
              })
            );
          } else {
            recommendations.push(
              buildInventoryReplenishmentRec({
                request_id,
                agent_run_id: context.agent_run_id,
                agent_name: AGENT_NAME,
                agent_version: AGENT_VERSION,
                item,
                rule,
              })
            );
          }

          observations.push(rule.reason);
        }

        if (ruleResults.length === 0 || ruleResults.every((r) => !r.triggered)) {
          observations.push(
            `${item.blood_group}/${item.component}: ${item.units_available} unit(s) — within acceptable range.`
          );
        }
      }

      // If no alerts triggered, emit monitoring recommendation
      if (recommendations.length === 0) {
        recommendations.push(
          buildMonitoringRec({
            request_id,
            agent_run_id: context.agent_run_id,
            agent_name: AGENT_NAME,
            agent_version: AGENT_VERSION,
            title: 'Inventory Status: All Within Range',
            text: `All ${inventory.length} inventory item(s) evaluated are within acceptable thresholds. No immediate action required.`,
            evidence: { items_checked: inventory.length },
          })
        );
      }

      return {
        recommendations,
        observations,
        rules_evaluated,
        tools_called: ['evaluateInventoryItem'],
        model_calls: [],
        confidence: 0.95,
        uncertainty: ['Inventory data reflects point-in-time snapshot provided in request'],
      };
    },
  });
}

module.exports = { run };
