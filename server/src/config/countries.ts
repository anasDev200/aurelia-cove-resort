/**
 * Country (ISO 3166-1 alpha-2) -> display currency (ISO 4217). Used only to pre-select a display currency;
 * bookings are always charged in the base currency (EUR). A country is offered only if the latest
 * exchange rates contain its currency.
 */
const byCurrency: Record<string, string> = {
  EUR: 'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES AD MC SM VA ME XK',
  USD: 'US EC SV PA PR GU VI AS MH FM PW TL',
  GBP: 'GB GG JE IM',
  AED: 'AE', SAR: 'SA', QAR: 'QA', KWD: 'KW', BHD: 'BH', OMR: 'OM', JOD: 'JO', ILS: 'IL', TRY: 'TR', EGP: 'EG',
  PKR: 'PK', INR: 'IN', BDT: 'BD', LKR: 'LK', NPR: 'NP', AFN: 'AF', MVR: 'MV',
  CNY: 'CN', HKD: 'HK', JPY: 'JP', KRW: 'KR', TWD: 'TW', SGD: 'SG', MYR: 'MY', THB: 'TH', IDR: 'ID', PHP: 'PH', VND: 'VN',
  AUD: 'AU', NZD: 'NZ', CAD: 'CA', MXN: 'MX', BRL: 'BR', ARS: 'AR', CLP: 'CL', COP: 'CO', PEN: 'PE', UYU: 'UY',
  CHF: 'CH LI', NOK: 'NO', SEK: 'SE', DKK: 'DK', ISK: 'IS', PLN: 'PL', CZK: 'CZ', HUF: 'HU', RON: 'RO', RSD: 'RS', UAH: 'UA', RUB: 'RU', KZT: 'KZ',
  ZAR: 'ZA', NGN: 'NG', KES: 'KE', GHS: 'GH', MAD: 'MA', TND: 'TN', TZS: 'TZ', UGX: 'UG', ETB: 'ET',
};

export const COUNTRY_CURRENCY: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(byCurrency).flatMap(([currency, codes]) => codes.split(' ').map((code) => [code, currency])),
);
