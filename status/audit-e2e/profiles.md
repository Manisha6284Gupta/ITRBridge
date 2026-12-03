# E2E profile cards

One card per worker. Type every value through the app; do not seed data.
Money is in rupees as the app shows it. Dates are ISO for clarity; use the
app's date control. "Confirm" on a bank row means tick the app's confirmation
box. Use the app's own "fill step by step" door and upload no papers.

Common values, unless a card overrides them:

- Bank: HDFC Bank, account `12345678901`, IFSC `HDFC0000001`, type Savings,
  account confirmed.
- State: use the state named in the card; PIN as shown.
- Regime: choose the one named in the card when the app asks. For a business
  return, the Form 10-IEA answer is **Yes** for Old and **No** for New.
- A salary row with TDS above zero needs the employer TAN `MUMA12345B`.
- A share row must use a name from the app's list. Use `Infosys Limited` or
  `Reliance Industries Limited` exactly.
- On the savings screen, answer the seven gate questions **Yes** only for the
  groups the card uses and **No** for the rest. The card's "Savings" row names
  the groups.
- Business nature codes are exact: `09023` Retail sale in non-specialized
  stores (44AD), `09008` Wholesale of household goods (44AD), `04024`
  Manufacture of textiles (44AD), `16013` Business and management consultancy
  (44ADA), `16004` Architectural profession (44ADA).

---

## P1.1 — Salaried software engineer, new regime (expected ITR-1)

| Screen | Values |
|---|---|
| Facts | Income: **Salary**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Ravi Sharma, PAN `ABCPE1234F`, DOB `1990-04-15`, father `Mohan Sharma`, mobile `9876543210`, email `ravi.sharma@example.com`, address `12 Main Road`, locality `Kothrud`, city `Pune`, state `Maharashtra`, PIN `411038`. Bank as common. |
| Salary | Acme Systems Pvt Ltd; gross `12,00,000`; TDS `0`; salary before benefits `12,00,000`; basic `6,00,000`; benefits `0`; profit in lieu `0`; section-10 exemptions `0`; retirement part `0`; professional tax `2,500`; entertainment `0`; employer NPS `50,000`; basic plus DA `6,00,000`; HRA: No. Employer type: Others. Address `Acme House`, Pune, Maharashtra. |
| Other income | Savings interest `8,000`. |
| Savings | Investments: No. Interest: Yes, `8,000` (80TTA is not allowed in the new regime; record what the app does). 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Salary, set retirement exemptions `50,000` while section-10 total is `0`, press Continue. Record the message, the field it names and where focus lands. Then set both to `0`. |
| Checkpoints | Form ITR-1; salary TDS row absent; employer NPS accepted in the new regime; no crash; Summary and Your file readable at 1440 and 390. |

---

## P1.2 — Retired central-government pensioner, old regime (expected ITR-1)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Sunita Verma, PAN `BCDPV5678G`, DOB `1960-05-10`, father `Ramesh Verma`, mobile `9876543211`, email `sunita.verma@example.com`, address `44 Beach Road`, locality `Besant Nagar`, city `Chennai`, state `Tamil Nadu`, PIN `600090`. Bank as common. |
| Salary | Central Government Pension; gross `8,40,000`; TDS `0`; salary before benefits `8,40,000`; basic `8,40,000`; benefits `0`; profit `0`; section-10 exemptions `0`; retirement `0`; professional tax `0`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: **Pensioner — central government**. Address `Pension Office`, Chennai, Tamil Nadu. |
| Other income | Fixed-deposit interest `45,000`; savings interest `40,000`. |
| Savings | Investments: No. Interest: Yes, `40,000` (80TTB). 80D: Yes, `50,000`, senior citizen: Yes. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Other income, add a savings-interest row with amount `0`. Press Continue. Record whether zero is refused and where. Then set `40,000`. |
| Checkpoints | Form ITR-1; 80TTB cap handled for a senior; no question that assumes a salary employer; pensioner employer type accepted. |

---

## P1.3 — Salaried manager with a home loan, old regime (expected ITR-1)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 1. Shares: no. Carried loss: no. Stops: none. |
| Details | Anil Mehta, PAN `CDEPM9012H`, DOB `1985-08-20`, father `Suresh Mehta`, mobile `9876543212`, email `anil.mehta@example.com`, address `7 Hill View`, locality `Andheri West`, city `Mumbai`, state `Maharashtra`, PIN `400058`. Bank as common. |
| Salary | Orbit Consulting Pvt Ltd; gross `15,00,000`; TDS `0`; salary before benefits `15,00,000`; basic `7,50,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: Others. Address `Orbit Park`, Mumbai, Maharashtra. |
| Other income | Savings interest `6,000`. |
| House | One property: self-occupied, rent `0`, municipal taxes `0`, interest `2,00,000`, loan purpose **Buying or building**, address `7 Hill View`, Mumbai, Maharashtra, share `100`. |
| House loan | Property 1; lender **Bank**; name `HDFC Bank`; account `HL123456`; date `2020-06-01`; total loan `40,00,000`; outstanding `30,00,000`; interest `2,00,000`; buying/building: Yes. |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `6,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In House, set your share to `90` with no co-owners. Continue. Record the message and focus. Then set `100`. |
| Checkpoints | Form ITR-1; home-loan interest capped at `2,00,000`; house and loan rows visible; no "co-owner" question invented. |

---

## P1.4 — Salaried teacher paying rent, old regime (expected ITR-1)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Priya Nair, PAN `DEFPN3456J`, DOB `1992-11-05`, father `Krishnan Nair`, mobile `9876543213`, email `priya.nair@example.com`, address `21 Lake Lane`, locality `Hauz Khas`, city `New Delhi`, state `Delhi`, PIN `110016`. Bank as common. |
| Salary | Green Valley School; gross `18,00,000`; TDS `0`; salary before benefits `18,00,000`; basic `9,00,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: **Yes**; HRA received `3,60,000`; rent paid `3,00,000`; place of work `Metro`; commission `0`; basic plus DA `9,00,000`. Employer type: Others. Address `School Road`, New Delhi, Delhi. |
| Other income | Savings interest `7,000`. |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `7,000`. 80D: Yes, `25,000`, senior: No. 80DDB: No. 80E: No. Disability: No. Donations: **Yes**: donee `Help Trust`, PAN `ABCDE1234F`, address `1 Charity Road`, city `New Delhi`, state `Delhi`, PIN `110001`, category `100% allowed`, cash `10,000`, other `0`. |
| Regime | Old. |
| Mistake probe | In Salary, set rent paid `4,00,000` while HRA received is `3,60,000`. Record whether the app refuses or caps. Then set rent `3,00,000`. |
| Checkpoints | Form ITR-1; HRA exemption computed once, not per employer; 80G row saved; no double counting. |

---

## P2.1 — Salaried investor with share gains, new regime (expected ITR-2)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 0. Shares: **Yes**. Carried loss: no. Stops: none. |
| Details | Karan Singh, PAN `EFGPS7890K`, DOB `1988-02-14`, father `Jasbir Singh`, mobile `9876543214`, email `karan.singh@example.com`, address `9 Palm Grove`, locality `Indiranagar`, city `Bengaluru`, state `Karnataka`, PIN `560038`. Bank as common. |
| Salary | Nimbus Tech Pvt Ltd; gross `20,00,000`; TDS `2,00,000`; TAN `MUMA12345B`; salary before benefits `20,00,000`; basic `10,00,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: Others. |
| Other income | Savings interest `12,000`. |
| Shares | Row 1: `Infosys Limited`, qty `100`, buy `2025-10-01`, sell `2026-02-01`, buy value `1,00,000`, sell value `1,50,000`, charges `1,000`. Row 2: `Reliance Industries Limited`, qty `100`, buy `2023-05-01`, sell `2026-02-01`, buy value `2,00,000`, sell value `3,00,000`, charges `2,000`. |
| Savings | Investments: No. Interest: Yes, `12,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Shares, use the name `Unknown Company` and press Continue. Record the message and focus. Then choose `Infosys Limited` again. |
| Checkpoints | Form ITR-2; STCG and LTCG shown separately; salary TDS and share sale both present; no silent ITR-1. |

---

## P2.2 — Retired investor with no salary, new regime (expected ITR-2)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 0. Shares: **Yes**. Carried loss: no. Stops: none. |
| Details | Meera Iyer, PAN `FGHPA2345L`, DOB `1958-09-30`, father `Raghav Iyer`, mobile `9876543215`, email `meera.iyer@example.com`, address `5 Garden Street`, locality `Kalyani Nagar`, city `Pune`, state `Maharashtra`, PIN `411006`. Bank as common. |
| Salary | Leave empty. |
| Other income | Dividend `40,000`; fixed-deposit interest `60,000`; savings interest `12,000`. |
| Shares | Row 1: `Infosys Limited`, qty `50`, buy `2025-11-01`, sell `2026-02-15`, buy `50,000`, sell `75,000`, charges `500`. Row 2: `Reliance Industries Limited`, qty `50`, buy `2022-04-01`, sell `2026-02-15`, buy `1,00,000`, sell `1,80,000`, charges `1,000`. |
| Savings | Investments: No. Interest: Yes, `12,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Other income, choose `Dividend` and amount `0`. Continue. Record the result, then set `40,000`. |
| Checkpoints | Form ITR-2 without a salary row; dividend and interest both present; no employer question forced. |

---

## P2.3 — Senior manager above ₹50 L, two homes, new regime (expected ITR-2)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: **2**. Shares: no. Carried loss: no. Stops: none. |
| Details | Rohit Desai, PAN `GHIPD6789M`, DOB `1978-12-03`, father `Vijay Desai`, mobile `9876543216`, email `rohit.desai@example.com`, address `88 Ridge Road`, locality `Sector 54`, city `Gurugram`, state `Haryana`, PIN `122002`. Bank as common. |
| Salary | Meridian Group; gross `60,00,000`; TDS `15,00,000`; TAN `MUMA12345B`; salary before benefits `60,00,000`; basic `30,00,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: Others. |
| Other income | Savings interest `15,000`. |
| House | Property 1: self-occupied, rent `0`, municipal `0`, interest `2,00,000`, loan purpose Buying, address `88 Ridge Road`, Gurugram, Haryana, share `100`. Property 2: **Let out**, rent `4,80,000`, municipal taxes `24,000`, interest `1,00,000`, loan purpose Buying, address `12 City Flats`, Gurugram, Haryana, share `100`. |
| House loans | Property 1: Bank, `HDFC Bank`, `HL223344`, `2018-04-01`, total `50,00,000`, outstanding `35,00,000`, interest `2,00,000`, buying: Yes. Property 2: Bank, `HDFC Bank`, `HL556677`, `2019-05-01`, total `40,00,000`, outstanding `28,00,000`, interest `1,00,000`, buying: Yes. |
| Savings | Investments: No. Interest: Yes, `15,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In House, add only one row while the facts say two homes. Continue. Record the message. Then add the second row. |
| Checkpoints | Form ITR-2 because income is above ₹50 L; both homes kept; let-out rent and interest both in the total; no ITR-1. |

---

## P2.4 — Salaried investor with an old capital loss, old regime (expected ITR-2)

| Screen | Values |
|---|---|
| Facts | Income: none. Homes: 0. Shares: **Yes**. Carried loss: **Yes**. Stops: none. |
| Details | Neha Kulkarni, PAN `HIJPK1234N`, DOB `1991-06-18`, father `Prakash Kulkarni`, mobile `9876543217`, email `neha.kulkarni@example.com`, address `3 River View`, locality `Baner`, city `Pune`, state `Maharashtra`, PIN `411045`. Bank as common. |
| Salary | Bluewave Ltd; gross `16,00,000`; TDS `1,20,000`; TAN `MUMA12345B`; salary before benefits `16,00,000`; basic `8,00,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: Others. |
| Other income | Savings interest `9,000`. |
| Shares | `Infosys Limited`, qty `100`, buy `2025-10-15`, sell `2026-02-20`, buy `1,00,000`, sell `1,49,000`, charges `1,000`. |
| Losses | Head `Shares or funds held for under a year`; year `2024-25`; amount `50,000`; filed on `2025-07-31`. |
| Savings | Investments: Yes, 80C `1,00,000`. Interest: Yes, `9,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Losses, set the amount to `0`. Continue. Record the message and focus. Then set `50,000`. |
| Checkpoints | Form ITR-2; carried-forward loss kept separate from this year's gain; no ITR-1; 80C in the old regime. |

---

## P3.1 — Retail shop owner with share gains, new regime (expected ITR-3)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: **Yes**. Carried loss: no. Stops: none. |
| Details | Vikram Rao, PAN `IJKPR5678P`, DOB `1983-03-22`, father `Suresh Rao`, mobile `9876543218`, email `vikram.rao@example.com`, address `14 Market Lane`, locality `C-Scheme`, city `Jaipur`, state `Rajasthan`, PIN `302001`. Bank as common. |
| Salary | Leave empty. |
| Other income | Savings interest `10,000`. |
| Shares | `Infosys Limited`, qty `100`, buy `2025-09-01`, sell `2026-01-20`, buy `1,00,000`, sell `1,50,000`, charges `1,000`. |
| Business | Presumptive business (44AD); name `Rao Traders`; nature `09023` Retail sale in non-specialized stores; turnover `80,00,000`; cash `5,00,000`; profit `8,00,000`; Form 10-IEA: **No** (new regime). |
| Savings | Investments: No. Interest: Yes, `10,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Business, set cash receipts `90,00,000` against turnover `80,00,000`. Continue. Record the message and both amounts. Then set `5,00,000`. |
| Checkpoints | Form ITR-3, not ITR-4, because a share sale is present; business and capital gains both in the return; no books refusal. |

---

## P3.2 — Independent consultant with share gains, old regime (expected ITR-3)

| Screen | Values |
|---|---|
| Facts | Income: **Professional**. Homes: 0. Shares: **Yes**. Carried loss: no. Stops: none. |
| Details | Sneha Joshi, PAN `JKLPS9012Q`, DOB `1986-07-11`, father `Anil Joshi`, mobile `9876543219`, email `sneha.joshi@example.com`, address `6 Tech Park`, locality `Gachibowli`, city `Hyderabad`, state `Telangana`, PIN `500032`. Bank as common. |
| Salary | Leave empty. |
| Other income | Fixed-deposit interest `20,000`; savings interest `8,000`. |
| Shares | `Infosys Limited`, qty `100`, buy `2025-08-15`, sell `2026-02-10`, buy `1,00,000`, sell `1,52,000`, charges `1,000`. |
| Business | Presumptive profession (44ADA); name `Joshi Design Studio`; nature `16013` Business and management consultancy; turnover `40,00,000`; cash `0`; profit `20,00,000`; Form 10-IEA: **Yes** (old regime). |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `8,000`. 80D: Yes, `25,000`, senior: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Business, set profit `10,00,000` against turnover `40,00,000` (below 50%). Continue. Record the message. Then set `20,00,000`. |
| Checkpoints | Form ITR-3 because a share sale is present; 44ADA accepted at exactly 50%; old-regime 80C kept. |

---

## P3.3 — Wholesale trader with profit above ₹50 L, new regime (expected ITR-3)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Arjun Menon, PAN `KLMPM3456R`, DOB `1980-01-09`, father `Ravi Menon`, mobile `9876543220`, email `arjun.menon@example.com`, address `20 Ring Road`, locality `Adajan`, city `Surat`, state `Gujarat`, PIN `395009`. Bank as common. |
| Salary | Leave empty. |
| Other income | Savings interest `10,000`. |
| Business | Presumptive business (44AD); name `Menon Wholesale`; nature `09008` Wholesale of household goods; turnover `2,50,00,000`; cash `0`; profit `60,00,000`; Form 10-IEA: **No**. |
| Savings | Investments: No. Interest: Yes, `10,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Business, set turnover `4,00,00,000` (above the ₹3 Cr cap) with profit `60,00,000`. Continue. Record the message. Then set `2,50,00,000`. |
| Checkpoints | Form ITR-3 because total income is above ₹50 L; ITR-4 is not chosen; the cap message names the limit. |

---

## P3.4 — Small manufacturer with a carried business loss, old regime (expected ITR-3)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: no. Carried loss: **Yes**. Stops: none. |
| Details | Divya Pillai, PAN `LMNPP7890S`, DOB `1984-10-27`, father `Mohan Pillai`, mobile `9876543221`, email `divya.pillai@example.com`, address `31 Industrial Estate`, locality `Peelamedu`, city `Coimbatore`, state `Tamil Nadu`, PIN `641004`. Bank as common. |
| Salary | Leave empty. |
| Other income | Savings interest `6,000`. |
| Business | Presumptive business (44AD); name `Pillai Products`; nature `04024` Manufacture of textiles; turnover `80,00,000`; cash `4,00,000`; profit `8,00,000`; Form 10-IEA: **Yes**. |
| Losses | Head `Business or profession`; year `2024-25`; amount `2,00,000`; filed on `2025-07-31`. |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `6,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Losses, set the filed-on date to `2026-04-01` (after the year). Continue. Record the message. Then set `2025-07-31`. |
| Checkpoints | Form ITR-3 because of the carried-forward business loss; loss and current profit both kept; no ITR-4. |

---

## P4.1 — Kirana shop owner, new regime (expected ITR-4)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Suresh Patel, PAN `MNOPT2345T`, DOB `1979-05-16`, father `Ramesh Patel`, mobile `9876543222`, email `suresh.patel@example.com`, address `8 Bazaar Street`, locality `Hazratganj`, city `Lucknow`, state `Uttar Pradesh`, PIN `226001`. Bank as common. |
| Salary | Leave empty. |
| Other income | Savings interest `10,000`. |
| Business | Presumptive business (44AD); name `Patel Kirana`; nature `09023` Retail sale in non-specialized stores; turnover `80,00,000`; cash `5,00,000`; profit `8,00,000`; Form 10-IEA: **No**. |
| Savings | Investments: No. Interest: Yes, `10,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Business, leave the turnover empty and press Continue. Record the message and focus. Then fill `80,00,000`. |
| Checkpoints | Form ITR-4; 44AD profit floor accepted; no capital-gains or loss question; Form 10-IEA answer accepted. |

---

## P4.2 — Freelance architect, old regime (expected ITR-4)

| Screen | Values |
|---|---|
| Facts | Income: **Professional**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Kavita Bhatt, PAN `NOPPB6789U`, DOB `1975-08-08`, father `Mahesh Bhatt`, mobile `9876543223`, email `kavita.bhatt@example.com`, address `2 Studio Lane`, locality `Koregaon Park`, city `Pune`, state `Maharashtra`, PIN `411001`. Bank as common. |
| Salary | Leave empty. |
| Other income | Fixed-deposit interest `45,000`; savings interest `9,000`. |
| Business | Presumptive profession (44ADA); name `Bhatt Architects`; nature `16004` Architectural profession; turnover `40,00,000`; cash `0`; profit `20,00,000`; Form 10-IEA: **Yes**. |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `9,000`. 80D: Yes, `25,000`, senior: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Business, set profit `15,00,000` against turnover `40,00,000` (below 50%). Continue. Record the message. Then set `20,00,000`. |
| Checkpoints | Form ITR-4; 44ADA accepted; 80C and 80D kept in the old regime; no business books question forced. |

---

## P4.3 — Shop owner with a part-time salary, new regime (expected ITR-4)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Manoj Gupta, PAN `OPQPG1234V`, DOB `1982-02-25`, father `Shyam Gupta`, mobile `9876543224`, email `manoj.gupta@example.com`, address `17 Market Road`, locality `Sitabuldi`, city `Nagpur`, state `Maharashtra`, PIN `440012`. Bank as common. |
| Salary | Part-time employer `Sunrise Stores`; gross `6,00,000`; TDS `0`; salary before benefits `6,00,000`; basic `3,00,000`; benefits `0`; profit `0`; exemptions `0`; retirement `0`; professional tax `2,500`; entertainment `0`; employer NPS `0`; HRA: No. Employer type: Others. |
| Other income | Savings interest `8,000`. |
| Business | Presumptive business (44AD); name `Gupta General Store`; nature `09023` Retail sale in non-specialized stores; turnover `60,00,000`; cash `4,00,000`; profit `6,00,000`; Form 10-IEA: **No**. |
| Savings | Investments: No. Interest: Yes, `8,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | New. |
| Mistake probe | In Salary, set TDS `5,000` and leave the employer TAN empty. Continue. Record the message and focus. Then set TDS `0`. |
| Checkpoints | Form ITR-4 with both salary and business; salary TDS rule fires when needed; no ITR-3 just because a salary row exists. |

---

## P4.4 — Cash-heavy trader with a home loan, old regime (expected ITR-4)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 1. Shares: no. Carried loss: no. Stops: none. |
| Details | Ritu Shah, PAN `PQRPS5678W`, DOB `1987-09-19`, father `Dinesh Shah`, mobile `9876543225`, email `ritu.shah@example.com`, address `25 Ring Road`, locality `Vijay Nagar`, city `Indore`, state `Madhya Pradesh`, PIN `452010`. Bank as common. |
| Salary | Leave empty. |
| Other income | Savings interest `7,000`. |
| House | One property: self-occupied, rent `0`, municipal `0`, interest `1,50,000`, loan purpose Buying, address `25 Ring Road`, Indore, Madhya Pradesh, share `100`. |
| House loan | Property 1: Bank, `HDFC Bank`, `HL778899`, `2017-07-01`, total `35,00,000`, outstanding `22,00,000`, interest `1,50,000`, buying: Yes. |
| Business | Presumptive business (44AD); name `Shah Traders`; nature `09023` Retail sale in non-specialized stores; turnover `1,20,00,000`; cash `30,00,000`; profit `12,00,000`; Form 10-IEA: **Yes**. |
| Savings | Investments: Yes, 80C `1,50,000`. Interest: Yes, `7,000`. 80D: No. 80DDB: No. 80E: No. Disability: No. Donations: No. |
| Regime | Old. |
| Mistake probe | In Business, set cash `1,30,00,000` against turnover `1,20,00,000`. Continue. Record the message and both amounts. Then set `30,00,000`. |
| Checkpoints | Form ITR-4 at the ₹2 Cr cash-heavy cap; cash share above 5% handled; home-loan interest and 80C both kept. |

---

## E1 — Facts say both business and professional (edge probe)

| Screen | Values |
|---|---|
| Facts | Income: **Both**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Use P4.1's details with PAN `RSTPA1234X`, name `Amit Bose`, email `amit.bose@example.com`. |
| Salary | Leave empty. |
| Business | Fill 44AD: `Bose Trading`, nature `09023` Retail sale in non-specialized stores, turnover `50,00,000`, cash `0`, profit `5,00,000`, Form 10-IEA `No`. |
| Expected | The app should ask for both a business and a profession, or refuse loudly. If it silently files one and drops the other, record a functional defect with the exact screen and values. |
| Mistake probe | None. The probe is the "both" facts itself. |

---

## E2 — 44AD plus three homes (edge probe)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: **more (3)**. Shares: no. Carried loss: no. Stops: none. |
| Details | Use P4.4's details with PAN `STUPB5678Y`, name `Bina Roy`, email `bina.roy@example.com`. |
| Business | 44AD: `Roy Stores`, nature `09023` Retail sale in non-specialized stores, turnover `80,00,000`, cash `0`, profit `8,00,000`, Form 10-IEA `No`. |
| Houses | Three rows: self-occupied (interest `2,00,000`), let-out (rent `3,60,000`, municipal `12,000`, interest `80,000`), let-out (rent `2,40,000`, municipal `8,000`, interest `60,000`). Loans for each, buying, bank. |
| Expected | Form ITR-3 because there are more than two homes; the house screen keeps three rows and does not crash. |
| Mistake probe | Add only two house rows while the facts say three. Continue. Record the message; then add the third. |

---

## E3 — 44ADA at the ₹75 L digital cap (edge probe)

| Screen | Values |
|---|---|
| Facts | Income: **Professional**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Use P4.2's details with PAN `TUVPC9012Z`, name `Farah Khan`, email `farah.khan@example.com`. |
| Business | 44ADA: `Khan Consulting`, nature `16013` Business and management consultancy, turnover `70,00,000`, cash `0`, profit `35,00,000`, Form 10-IEA `No`. |
| Expected | Form ITR-4 at the ₹75 L digital cap; the app accepts exactly ₹70 L and the 50% floor. |
| Mistake probe | Set profit `30,00,000` (below 50%). Continue. Record the message; then set `35,00,000`. |

---

## E4 — 44AD at the ₹3 Cr digital cap (edge probe)

| Screen | Values |
|---|---|
| Facts | Income: **Business**. Homes: 0. Shares: no. Carried loss: no. Stops: none. |
| Details | Use P4.1's details with PAN `UVWPD3456A`, name `Gopal Nair`, email `gopal.nair@example.com`. |
| Business | 44AD: `Nair Supplies`, nature `09023` Retail sale in non-specialized stores, turnover `3,00,00,000`, cash `0`, profit `18,00,000`, Form 10-IEA `No`. |
| Expected | Form ITR-4 at the ₹3 Cr digital cap; exactly ₹3 Cr is accepted, one rupee above is refused with the cap message. |
| Mistake probe | Raise turnover to `3,00,00,001`. Continue. Record the message; then set `3,00,00,000`. |
