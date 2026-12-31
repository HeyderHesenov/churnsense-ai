# The proof of the forecast: results

**All of the data is synthetic.** The generator wrote the relations that the model finds. This result does not show that the forecast would work for real customers.

Written by `make saas-forecast-report` from the result of each seed in this folder. The rules were fixed before: [the protocol](../../docs/V2_FORECAST_PROOF.md).

**The forecast has passed: its order finds more leavers than the simple way, and its probabilities are right on average.**

| Condition | Result | Numbers |
| --- | --- | --- |
| (a) at least 5 more leavers in 100 calls than the simple way, interval above zero | passed | mean +8.9, 95% interval +5.4 to +12.4 |
| (b) more than the rules, interval above zero | passed | mean +16.5, 95% interval +12.6 to +20.4 |
| (c) on seed 777 no fewer than either | passed | +9 against the simple way, +22 against the rules |
| (d) mean forecast over the share that left within 0.8 to 1.25 | passed | 30 days 1.007, 60 days 1.028, 90 days 1.019 |

**In 8 of 33 pairs of a seed and a currency the simple way finds leavers with more MRR than the forecast does:** 2001 EUR, 2001 GBP, 2002 EUR, 2003 GBP, 2005 USD, 2007 USD, 2009 GBP, 2010 EUR. The numbers are below.

## Each seed

Leavers found in 100 calls: 25 on each of four dates. The interval beside a difference is inside the seed, from drawing its accounts again, each with all of its dates; it decides nothing.

| Seed | Forecast | Simple way | Rules | Forecast minus simple | 95% | minus rules | 95% |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2001 | 23 | 9 | 4 | +14 | +4 to +27 | +19 | +8 to +31 |
| 2002 | 12 | 7 | 2 | +5 | 0 to +14 | +10 | +4 to +20 |
| 2003 | 24 | 17 | 7 | +7 | -3 to +17 | +17 | +6 to +27 |
| 2004 | 19 | 11 | 4 | +8 | -1 to +15 | +15 | +4 to +23 |
| 2005 | 18 | 16 | 5 | +2 | -4 to +11 | +13 | +5 to +22 |
| 2006 | 24 | 8 | 4 | +16 | +5 to +23 | +20 | +9 to +29 |
| 2007 | 11 | 9 | 4 | +2 | -2 to +13 | +7 | +2 to +17 |
| 2008 | 23 | 13 | 5 | +10 | +3 to +22 | +18 | +9 to +28 |
| 2009 | 26 | 13 | 6 | +13 | +3 to +24 | +20 | +9 to +30 |
| 2010 | 35 | 23 | 9 | +12 | 0 to +24 | +26 | +11 to +34 |
| **mean of the ten** | 21.5 | 12.6 | 5.0 | +8.9 |  | +16.5 |  |
| 777 (built with) | 30 | 21 | 8 | +9 | +1 to +20 | +22 | +11 to +34 |
| 101 (built with) | 10 | 7 | 3 | +3 | -2 to +14 | +7 | +2 to +18 |
| 202 (built with) | 25 | 12 | 8 | +13 | +2 to +21 | +17 | +6 to +28 |

Seed 777, the site's own, has a difference of +9. Of the 10 test seeds, 5 have a larger one. It was used to build the model and is not counted in the mean.

## Other numbers of calls

Mean of the ten test seeds: leavers found and, in brackets, how many different accounts they are. One account can be called on more than one date.

| Calls a date | Calls in all | Forecast | Simple way | Rules | Seeds where the forecast finds more than the simple way |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 40 | 10.6 (6.2) | 5.4 (3.3) | 2.7 (2.5) | 10 of 10 |
| 25 | 100 | 21.5 (12.4) | 12.6 (6.3) | 5.0 (4.5) | 10 of 10 |
| 50 | 200 | 35.7 (20.5) | 23.6 (12.0) | 11.9 (9.6) | 10 of 10 |
| 100 | 400 | 62.6 (34.8) | 43.2 (21.2) | 20.5 (16.6) | 10 of 10 |

## Probabilities

Ratio: the mean forecast over the share that left. PR-AUC of a forecast that knows nothing is the share that left.

| Seed | 30 days: ratio | PR-AUC | share that left | 60 days: ratio | PR-AUC | share that left | 90 days: ratio | PR-AUC | share that left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2001 | 1.012 | 0.173 | 1.2% | 0.962 | 0.191 | 2.6% | 0.959 | 0.222 | 3.9% |
| 2002 | 1.021 | 0.179 | 1.3% | 1.072 | 0.203 | 2.6% | 1.049 | 0.236 | 3.9% |
| 2003 | 0.944 | 0.179 | 1.3% | 0.965 | 0.201 | 2.7% | 0.942 | 0.237 | 4.0% |
| 2004 | 0.989 | 0.177 | 1.4% | 1.028 | 0.214 | 2.7% | 1.039 | 0.243 | 4.0% |
| 2005 | 0.998 | 0.160 | 1.3% | 1.006 | 0.181 | 2.7% | 0.989 | 0.207 | 4.0% |
| 2006 | 1.001 | 0.195 | 1.3% | 1.025 | 0.187 | 2.6% | 1.028 | 0.219 | 3.8% |
| 2007 | 1.082 | 0.194 | 1.3% | 1.106 | 0.185 | 2.5% | 1.084 | 0.208 | 3.9% |
| 2008 | 1.092 | 0.199 | 1.2% | 1.105 | 0.198 | 2.5% | 1.053 | 0.236 | 3.8% |
| 2009 | 1.016 | 0.167 | 1.3% | 1.045 | 0.201 | 2.6% | 1.039 | 0.238 | 3.9% |
| 2010 | 0.918 | 0.149 | 1.4% | 0.962 | 0.184 | 2.7% | 1.003 | 0.222 | 4.0% |
| 777 | 0.953 | 0.216 | 1.4% | 0.962 | 0.230 | 2.9% | 0.952 | 0.258 | 4.3% |
| 101 | 1.001 | 0.151 | 1.2% | 1.024 | 0.182 | 2.6% | 0.975 | 0.235 | 4.0% |
| 202 | 0.998 | 0.171 | 1.3% | 1.012 | 0.209 | 2.7% | 0.959 | 0.237 | 4.1% |

The accounts of a seed in ten equal groups by their forecast; mean of the ten test seeds:

| Tenth, from the lowest | 30 days: forecast | left | 60 days: forecast | left | 90 days: forecast | left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.0% | 0.1% | 0.0% | 0.1% | 0.0% | 0.0% |
| 2 | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| 3 | 0.0% | 0.1% | 0.0% | 0.1% | 0.0% | 0.0% |
| 4 | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| 5 | 0.0% | 0.0% | 0.0% | 0.0% | 0.1% | 0.0% |
| 6 | 0.4% | 0.5% | 1.3% | 1.5% | 2.4% | 2.7% |
| 7 | 0.9% | 0.8% | 2.4% | 2.5% | 4.0% | 4.2% |
| 8 | 1.3% | 1.0% | 3.3% | 3.3% | 5.4% | 5.7% |
| 9 | 2.1% | 1.8% | 5.1% | 4.8% | 8.0% | 7.9% |
| 10 | 8.3% | 8.5% | 14.7% | 13.9% | 19.9% | 18.7% |

## Weak groups

Leaving within 90 days, mean of the ten test seeds. A row is an account on one date. The share that left differs between groups, so PR-AUC is also given over it: how much better than knowing nothing.

| Group | Rows | Leavers | Left | Forecast | Ratio | PR-AUC | PR-AUC over the share that left |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| segment: Enterprise | 5,739 | 106 | 1.8% | 2.0% | 1.11 | 0.203 | 11.0 |
| segment: Mid-Market | 12,517 | 382 | 3.0% | 3.2% | 1.05 | 0.222 | 7.3 |
| segment: SMB | 17,111 | 900 | 5.3% | 5.2% | 0.99 | 0.236 | 4.5 |
| currency: EUR | 9,218 | 374 | 4.1% | 4.0% | 1.00 | 0.243 | 6.0 |
| currency: GBP | 5,019 | 201 | 4.0% | 4.0% | 1.00 | 0.241 | 6.0 |
| currency: USD | 21,130 | 812 | 3.8% | 4.0% | 1.03 | 0.220 | 5.7 |
| billing: annual | 22,835 | 589 | 2.6% | 2.5% | 0.96 | 0.288 | 11.2 |
| billing: monthly | 12,532 | 798 | 6.4% | 6.8% | 1.06 | 0.174 | 2.7 |
| customer for 180 days or less | 4,132 | 127 | 3.1% | 3.0% | 0.99 | 0.165 | 5.4 |
| customer for longer | 31,234 | 1,260 | 4.0% | 4.1% | 1.02 | 0.233 | 5.8 |
| no usage data in 4 weeks | 1,054 | 46 | 4.3% | 4.3% | 0.98 | 0.175 | 4.0 |
| with usage data | 34,313 | 1,341 | 3.9% | 4.0% | 1.02 | 0.229 | 5.9 |

## MRR of the leavers found

In 100 calls. Each currency on its own: amounts in two currencies are never added up. An account found on two dates counts on each. The test seeds, then the site's.

| Seed | Currency | Forecast | Simple way | Rules |
| --- | --- | ---: | ---: | ---: |
| 2001 | EUR | 238,264.00 | 283,452.00 | 94,484.00 |
| 2001 | GBP | 126,005.00 | 232,260.00 | 126,005.00 |
| 2001 | USD | 1,338,762.79 | 523,533.00 | 210,414.29 |
| 2002 | EUR | 576,291.30 | 625,419.30 | 208,473.10 |
| 2002 | GBP | 153,734.00 | 76,867.00 | 0.00 |
| 2002 | USD | 296,763.50 | 0.00 | 0.00 |
| 2003 | EUR | 248,107.40 | 100,883.00 | 100,883.00 |
| 2003 | GBP | 455,040.00 | 700,335.00 | 227,520.00 |
| 2003 | USD | 1,239,523.35 | 1,176,818.60 | 538,685.20 |
| 2004 | EUR | 567,457.00 | 518,240.00 | 129,560.00 |
| 2004 | GBP | 392,472.00 | 392,472.00 | 261,648.00 |
| 2004 | USD | 849,747.50 | 476,733.40 | 126,795.00 |
| 2005 | EUR | 431,814.00 | 431,814.00 | 0.00 |
| 2005 | GBP | 0.00 | 0.00 | 0.00 |
| 2005 | USD | 2,453,152.60 | 2,482,784.20 | 976,051.40 |
| 2006 | EUR | 636,613.60 | 516,691.60 | 140,051.20 |
| 2006 | GBP | 585,549.58 | 341,517.00 | 113,839.00 |
| 2006 | USD | 830,796.50 | 140,541.00 | 219,462.00 |
| 2007 | EUR | 241,740.00 | 241,740.00 | 80,580.00 |
| 2007 | GBP | 121,107.00 | 0.00 | 0.00 |
| 2007 | USD | 659,298.20 | 684,582.40 | 366,291.40 |
| 2008 | EUR | 989,570.70 | 667,458.80 | 386,140.00 |
| 2008 | GBP | 343,154.80 | 278,964.80 | 139,482.40 |
| 2008 | USD | 573,787.90 | 570,860.50 | 72,450.90 |
| 2009 | EUR | 373,354.00 | 239,370.00 | 119,685.00 |
| 2009 | GBP | 694,094.00 | 828,899.60 | 318,117.20 |
| 2009 | USD | 1,368,345.50 | 890,567.00 | 526,219.00 |
| 2010 | EUR | 925,240.10 | 1,102,231.70 | 546,245.50 |
| 2010 | GBP | 843,242.84 | 343,887.00 | 0.00 |
| 2010 | USD | 2,429,182.41 | 1,859,091.20 | 896,532.21 |
| 777 | EUR | 1,439,973.20 | 1,380,193.20 | 460,064.40 |
| 777 | GBP | 203,820.00 | 203,820.00 | 101,910.00 |
| 777 | USD | 1,445,814.10 | 1,087,300.70 | 446,065.60 |

Made from commit cdaec04dc03f.
