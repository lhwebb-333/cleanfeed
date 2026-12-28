// Turns the weather service's census place name into "City, ST".
// "Nashville-Davidson metropolitan government (balance)" + "TN" -> "Nashville, TN"
// "Indianapolis city (balance)" -> "Indianapolis"; "Louisville/Jefferson County metro government" -> "Louisville"
// Real hyphenated cities (Winston-Salem, Wilkes-Barre) are left alone.
const GOV_MARKERS = /(metropolitan|metro|consolidated|unified) government|\(balance\)|urban county|\bcounty\b/i;

export function formatCity(raw = "") {
  let city = String(raw).trim();
  if (!city) return "";
  const consolidated = GOV_MARKERS.test(city);
  city = city
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+(metropolitan|metro|consolidated|unified)\s+government$/i, "")
    .replace(/\s+urban county$/i, "")
    // Census tags are lowercase ("Indianapolis city"); real names are capitalized ("Kansas City").
    .replace(/\s+(city and borough|city|town|village|borough|CDP|municipality)$/, "")
    .trim();
  // City-county names: keep the city half ("Nashville-Davidson" -> "Nashville").
  if (consolidated) city = city.split(/[-/]/)[0].trim();
  return city;
}

const US_STATES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR".split(" "));

export function formatPlace(location) {
  if (!location) return "";
  const city = formatCity(location.city);
  const state = US_STATES.has(location.state) ? location.state : "";
  return [city, state].filter(Boolean).join(", ");
}
