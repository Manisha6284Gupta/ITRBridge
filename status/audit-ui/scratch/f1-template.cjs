const ROOT = require('path').resolve(__dirname, '../../..');
const keys = ['PinCode', 'MobileNo', 'EmailAddress', 'ResidenceNo', 'LocalityOrArea',
  'CityOrTownOrDistrict', 'AadhaarCardNo', 'ReceiptNo', 'OrigRetFiledDate', 'UseForRefund',
  'AccountType', 'CountryCodeMobile'];
for (const n of ['1', '2', '3', '4']) {
  const t = require(ROOT + '/data/cbdt/templates/uploaditr' + n + '_2026.json');
  const paths = Object.keys(t);
  const out = [];
  for (const key of keys) {
    const hits = paths.filter((p) => p === key || p.endsWith('.' + key));
    out.push(key + '=' + (hits.length === 0 ? 'ABSENT' : hits.length));
  }
  console.log('ITR-' + n, out.join(' '));
}
