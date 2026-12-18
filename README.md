# Victor · Support för Microsoft-miljöer

[Öppna Victor](https://ettskott.github.io/victor-support/) · [Hämta Windows-paketet](https://github.com/EttSkott/victor-support/releases/latest/download/Victor-Windows.zip) · [Lokal installation](windows/README.md)

Victor är en svensk, skrivskyddad supportportal. Öppna demot och tryck **Ctrl+K**. Sök på **Elsa**, välj träffen i Entra ID och klicka på **Jämför AD och Entra ID** för att prova en hybridkontroll. Organisationen Nordvik AB och katalogposterna i demot är fiktiva.

| Miljö | Starta här | Vad teknikern kan se |
| --- | --- | --- |
| Moln | Välj **Anslut domän → Moln** i webbläsaren. | Användare, grupper, Intune-enheter, licenser och driftstatus via Microsoft Graph. |
| Lokal AD | Kör [Windows-paketet](windows/README.md) på en domänansluten Windows-dator med RSAT och kontakt med AD. | Kontostatus, utelåsning, lösenordsdatum, grupper, direkta medlemmar och datorobjekt i Windows-kontots domän. |
| Hybrid | Kör Windows-paketet, välj **Hybrid** och anslut även Microsoft 365. | Sökningar i båda katalogerna, separat källmärkning och jämförelse vid entydigt matchande UPN. |

### Användning i en organisation

Låt IT granska koden, beroendena, hostingmiljön och behörigheterna. Använd helst en egen granskad version på ett separat HTTPS-ursprung som organisationen kontrollerar. GitHub Pages-projekt på samma värdnamn kan dela webbläsarlagring. Ett godkänt ursprung för en appregistrering måste vara under betrodd kontroll. Prova mot en testmiljö innan ni använder riktiga supportärenden.

## Koppla Microsoft 365

En administratör eller behörig appägare registrerar Victor en gång per organisation. Använd enbart klient-ID och returadresser ni själva godkänt.

1. Öppna [Microsoft Entra](https://entra.microsoft.com/). Under **Appregistreringar** skapar du en [app för endast den egna katalogen](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app).
2. Välj [Ensidesprogram (SPA)](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-redirect-uri). Lägg till exakt den returadress som gäller. Den visas även under **Anslut domän → Så registrerar du Victor i Entra**.
3. Välj delegerade Microsoft Graph-behörigheter för de vyer ni behöver. Begär administratörsgodkännande enligt organisationens policy. Skapa ingen klienthemlighet.
4. Ange domän eller tenant-ID och appens program-ID (klient-ID) i Victor. Logga in i Microsofts fönster. Victor hämtar driftstatus och frågar om ytterligare läsåtkomst vid behov. Kontots behörigheter, organisationens policyer och produktlicenser gäller fortfarande.
5. Vid egen distribution kan IT sätta `VITE_ENTRA_CLIENT_ID` när appen byggs. Då räcker det att teknikern anger domänen och loggar in. Värdet är offentligt i den byggda appen. Lägg aldrig in lösenord, certifikat eller hemligheter i bygget.

| Miljö | Returadress |
| --- | --- |
| Den publicerade versionen | `https://ettskott.github.io/victor-support/redirect.html` |
| Windows-paketet i hybridläge | `http://localhost:47321/redirect.html` |
| Egen webbserver | Den fullständiga HTTPS-adressen till `redirect.html` i Victor-mappen |

[Microsofts MSAL-brygga](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge) kräver att returfilen kan visas utan Cross-Origin-Opener-Policy. Victor använder Microsofts publika moln. Nationella moln och privata Microsoft-konton ingår inte.

| Vy | Delegerad Graph-behörighet |
| --- | --- |
| Inloggning | `User.Read` |
| Användare och användarjämförelse | `User.Read.All` |
| Grupper | `GroupMember.Read.All` |
| Gruppmedlemmar | Gruppbehörigheten samt `User.ReadBasic.All` om `User.Read.All` saknas |
| Intune | `DeviceManagementManagedDevices.Read.All` |
| Licenser | `LicenseAssignment.Read.All` |
| Driftstatus | `ServiceHealth.Read.All` |

Se [Microsofts behörighetsreferens](https://learn.microsoft.com/en-us/graph/permissions-reference). Vid nekad åtkomst går det att fortsätta använda andra vyer.

## Det dagliga arbetet

- Sök i början av namn, e-post eller UPN med minst två tecken. Enheter söks med enhetsnamn. I anslutet läge visas högst 50 träffar per kategori och källa eller 50 direkta användarmedlemmar per grupp. Demot har friare fritextsökning.
- I hybridläge går söktexten till både AD och Microsoft Graph. Kontrollera att katalogerna hör till samma organisation. Lika UPN är en jämförelsepunkt. Det bevisar inte kontots identitet eller hur objektet är länkat i synkroniseringen.
- Historiken visar ögonblicksbilder från den aktuella fliken. Gör en ny sökning för aktuella värden. Uppdatera licenser och driftstatus med **Uppdatera**.
- **Verktygslåda** har e-postanalys, DNS-kontroller, en IPv4-kalkylator, 24 felkoder, åtta lokala felsökningskommandon och en mall för ärendeanteckningar. Kopiera anteckningen innan du lämnar vyn.
- Checklistorna för lösenord, MFA, Intune och e-post hjälper teknikern att göra rätt kontroller. Administrativa ändringar sker i organisationens godkända verktyg. Fjärrsupport kräver ett separat verktyg och användarens godkännande.
- Välj **Anslutning → Koppla från** för att rensa Victor-sessionen. Microsofts andra sessioner kan finnas kvar. Avsluta den lokala processen med **Ctrl+C**.

## Dataflöden

Webbplatsen är statisk. GitHub distribuerar publika webbfiler. Inloggning sker via MSAL och Microsofts inloggningssida. Katalogsvar och historik hanteras i flikens minne. Genvägar och, om du kryssar i det, domän och klient-ID sparas i webbläsarens lokala lagring.

Windows-komponenten körs med teknikerns befintliga behörigheter och lyssnar på loopback. GitHub-sidan ansluter aldrig till ett AD-API på användarens dator. Windows-versionen serverar hela portalen lokalt. Läs [anvisningarna för Windows](windows/README.md) för sessionsnyckel, nätverkskrav och begränsningar.

DNS-kontrollen skickar de efterfrågade publika namnen till [Google Public DNS](https://developers.google.com/speed/public-dns/docs/doh/json) vid aktivt val, även i demoläge. Använd bara godkända publika namn. E-posthuvuden och anteckningar bearbetas i webbläsaren. Externa länkar öppnar riktiga tjänster. Undvik hemligheter och personuppgifter i anteckningar och felsökning.

## Bygg och verifiera

Med Node.js 24 och npm i projektmappen kör du följande.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium --only-shell
npm run e2e
```

Byggresultatet i `dist` kan serveras statiskt. För Windows-paketet ska `dist` och `windows` ligga bredvid varandra. Kör även `.\windows\Test-Victor.ps1` i Windows PowerShell 5.1. Testerna använder syntetiska katalogposter och simulerade Microsoft-svar. Verifiera särskilt organisationsspecifika behörigheter, Intune-filtrering, hybridkoppling och AD-fält i er egen pilotmiljö.

GitHub Actions testar, bygger och publicerar `main` via Pages. [Licenstexter för tredjepartsbibliotek](https://github.com/EttSkott/victor-support/blob/main/public/THIRD-PARTY-NOTICES.txt) följer med bygget. Victor är ett fristående projekt.
