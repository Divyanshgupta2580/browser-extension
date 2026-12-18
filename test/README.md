# Tests

```sh
npm test             # unit/: node --test
npm run test:e2e     # e2e/: Playwright with a real gateway (see the README for its setup)
```

`mock/` holds local copies of the chat sites, built on the sites' real editor libraries, that the browser tests run against.

**All test data is synthetic.** People, companies, addresses and conversations are made up. Phone numbers use reserved fiction ranges where a country has one (North America 555-01xx, UK Ofcom drama ranges, Australian ACMA ranges); the detector tests also need numbers in the real format of countries without such a range, and those were made up to pass the format checks: they are not anyone's number. Card numbers are published test cards, and ids, keys and tokens are generated or invented. If you find something that looks like real personal data, please report it privately (see SECURITY.md).
