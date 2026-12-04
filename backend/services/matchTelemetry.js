/**
 * Metro Buddy — Match Quality Telemetry
 * Privacy-preserving, non-invasive telemetry for tracking match conversions & journey lifecycle.
 */

const matchTelemetryEvents = [];

function logTelemetry(eventType, data = {}) {
  const event = {
    eventType,
    timestamp: new Date().toISOString(),
    ...data,
  };

  matchTelemetryEvents.push(event);
  if (matchTelemetryEvents.length > 500) {
    matchTelemetryEvents.shift(); // Keep bounded memory buffer
  }

  console.log(`📊 [Telemetry] ${eventType}:`, JSON.stringify(data));
  return event;
}

function getRecentTelemetry(limit = 50) {
  return matchTelemetryEvents.slice(-limit);
}

module.exports = {
  logTelemetry,
  getRecentTelemetry,
};
