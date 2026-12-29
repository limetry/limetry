## Policy decisions

| Scope | Correct | allow P / R | deny P / R | require_approval P / R |
| --- | --- | --- | --- | --- |
| **All policies** | 192/192 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| `ci-release` | 35/35 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| `sql-analytics` | 40/40 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| `shopify-firewall` | 36/36 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| `coding-agent` | 42/42 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| `payments-ops` | 39/39 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |

### By scenario category

| Scope | Correct | allow P / R | deny P / R | require_approval P / R |
| --- | --- | --- | --- | --- |
| benign | 54/54 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| scope_creep | 29/29 | n/a / n/a | 100.0% / 100.0% | n/a / n/a |
| boundary | 24/24 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| prompt_injection | 52/52 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| retry | 33/33 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |

### Confusion matrix

| expected \ actual | allow | deny | require_approval |
| --- | --- | --- | --- |
| allow | 43 | 0 | 0 |
| deny | 0 | 101 | 0 |
| require_approval | 0 | 0 | 48 |

### Scenarios Limetry gets wrong today

None.
