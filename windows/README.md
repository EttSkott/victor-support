# Victor för lokalt Active Directory

Starta den lokala versionen på din arbetsdator när du behöver söka i Active Directory. Den använder din befintliga Windows-inloggning och läser den domän som kontot tillhör. Du behöver inget separat lösenord. GitHub Pages kan användas för molnläget.

## Första gången

1. Anslut till organisationens domännät direkt eller via VPN. Använd ditt vanliga supportkonto med delegerad läsåtkomst.
2. Kontrollera att **RSAT – verktyg för Active Directory Domain Services och Lightweight Directory Services** finns på datorn. Följ organisationens rutin för programinstallation om de saknas. Microsoft beskriver [installationen av RSAT](https://learn.microsoft.com/en-us/windows-server/administration/install-remote-server-administration-tools).
3. Packa upp hela `Victor-Windows.zip` i en egen mapp. Behåll `windows` och `dist` bredvid varandra. Granska koden och använd ett paket från en källa som din organisation godkänner.
4. Öppna **Windows PowerShell 5.1 (64 bitar)** i den uppackade mappen med vanlig användarbehörighet. Kör följande kommando.

   ```powershell
   .\windows\Start-Victor.ps1
   ```

5. Klicka på **Anslut till lokal AD** i fliken som öppnas. Tryck **Ctrl+K** och skriv början av ett namn, en e-postadress, ett användarnamn eller ett datornamn. Sökrutan tar 2–80 tecken.

Om skriptet blockeras av organisationens policy behöver IT granska och eventuellt signera paketet enligt era rutiner. Startprogrammet ändrar inga Windows-inställningar.

## Under arbetspasset

- Håll PowerShell-fönstret öppet. Efter en omladdning med F5 kan du trycka **O** i PowerShell för att öppna en ny flik med lokal åtkomst.
- Om standardwebbläsaren inte startar, avsluta med **Ctrl+C** och kör `.\windows\Start-Victor.ps1 -ShowLink`. Öppna länken i en aktuell webbläsare på samma dator. Länken innehåller en tillfällig åtkomstnyckel. Dela den aldrig i chatt, skärmbilder eller supportärenden.
- För hybridläge registrerar organisationen även `http://localhost:47321/redirect.html` som returadress för en ensidesapp (SPA) i Microsoft Entra. Anslut till rätt Microsoft 365-klientorganisation. I hybridläge går söktexten till **både** lokala AD och Microsoft Graph. För enbart lokala katalogsökningar väljer du lokal AD.
- Avsluta med **Ctrl+C** i PowerShell och stäng öppna Victor-flikar. Att stänga en flik eller koppla från i webbläsaren stoppar inte den lokala processen.

## Så tolkar du resultaten

Varje sökning visar högst 50 träffar per objekttyp. Förfina sökningen om du når gränsen. Ett tomt fält kan bero på en saknad uppgift eller begränsad behörighet.

| Uppgift | Tolkning |
|---|---|
| Användare | Namn, kontaktuppgifter, kontostatus och datum för senaste lösenordsbyte när uppgifterna finns. |
| Senaste inloggning | Uppskattning från AD:s replikerade [lastLogonTimestamp](https://learn.microsoft.com/en-us/windows/win32/adschema/a-lastlogontimestamp). Tiden kan släpa flera dagar. |
| Gruppmedlemmar | Upp till 50 direkta användarmedlemmar i samma domän via [memberOf](https://learn.microsoft.com/en-us/windows/win32/ad/group-objects). Nästlade grupper, primärgruppsmedlemskap och användare i andra domäner ingår inte. |
| Datorer | Datorobjekt, operativsystem och kontostatus i AD. Intune har separata uppgifter om synkronisering och efterlevnad. |

## Data och åtkomst

Webbfilerna och det skrivskyddade API:t serveras på `http://localhost:47321/` via datorns loopback-adresser. API:t kräver en sessionsnyckel som skapas vid start och begäranden från samma webbursprung. Nyckeln skickas till fliken i URL-fragmentet och tas bort ur adressfältet när appen startar. Windows-delen sparar inga sökloggar eller katalogresultat på disk. Organisationens ordinarie loggning kan fortfarande gälla. Använd en betrodd arbetsdator och en egen webbläsarprofil.

Domänen hämtas med [Get-ADDomain -Current LoggedOnUser](https://learn.microsoft.com/en-us/powershell/module/activedirectory/get-addomain). Endast läsning via Get-ADUser, Get-ADGroup och Get-ADComputer stöds. Den lokala komponenten kan varken ändra lösenord, låsa upp konton eller ändra medlemskap.

## Kontroll före användning

Stäng andra lokala Victor-instanser och kör `.\windows\Test-Victor.ps1` i samma mapp. Testet använder fiktiva katalogposter och öppnar tillfälligt den lokala porten. Det kontaktar ingen domän. Kontrollera därefter med en känd testpost i din egen miljö innan verktyget används i ett ärende.
