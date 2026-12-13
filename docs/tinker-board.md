# Løft på dit eget Tinker Board

Denne guide er til dig, ejeren. Du gør kun de dele, der kræver dine hænder eller din router – resten sætter Claude op
over SSH fra din PC. Det tager ca. 30 minutter. Intet koster penge.

> Send aldrig adgangskoder eller nøgler til Claude eller i et issue. Claude skal kun have boardets **IP-adresse** (trin 4).

## Det skal du bruge

- Dit **ASUS Tinker Board** og dets strømforsyning (5 V, mindst 3 A – en svag lader giver mærkelige fejl).
- Et **microSD-kort på mindst 16 GB** (helst 32 GB, "A1" eller "A2" på kortet) og en kortlæser til PC'en.
  Har du en USB-SSD, kan den bruges i stedet – den holder længere end et SD-kort.
- Et **netværkskabel** fra boardet til routeren.
- Et **HDMI-kabel** til skærmen (bruges først senere, til OverView-skærmen).

## 1. Find ud af, hvilken model du har

Modellen står trykt på printpladen, typisk ved siden af logoet:

| Står der | Det er | Armbian-side |
|---|---|---|
| *Tinker Board* | 32-bit, 2 GB RAM | armbian.com/tinkerboard |
| *Tinker Board S* | 32-bit, 2 GB RAM, 16 GB indbygget lager (eMMC) | armbian.com/tinkerboard |
| *Tinker Board 2* eller *2S* | 64-bit, 2–4 GB RAM | armbian.com/tinkerboard-2 |

Skriv modellen i en kommentar på issue #866 – det afgør, hvordan Claude sætter Docker op.

## 2. Hent Armbian

1. Åbn Armbian-siden for din model (tabellen ovenfor).
2. Vælg den nyeste **Debian**-udgave uden skrivebord – den hedder typisk **Minimal / IOT** eller **Server/CLI**.
   (Ikke en med "Desktop", "Gnome" eller "XFCE".)
3. Gem filen (den ender på `.img.xz`). Du behøver ikke pakke den ud.

## 3. Læg Armbian på kortet

1. Hent og installér **balenaEtcher** fra etcher.balena.io.
2. Sæt microSD-kortet i PC'en.
3. Åbn balenaEtcher: **Flash from file** → vælg Armbian-filen → **Select target** → vælg **SD-kortet**
   (tjek størrelsen, så du ikke vælger en anden disk) → **Flash!**
4. Når den siger *Flash Complete*, tag kortet ud. Ignorér Windows, hvis den beder dig "formatere" kortet – tryk **Annuller**.

## 4. Start boardet og find dets adresse

1. Sæt kortet i boardet, sæt netværkskablet i routeren, og tilslut strøm til sidst.
2. Vent 2–3 minutter (første opstart tager lidt tid).
3. Åbn routerens side i browseren: **http://192.168.50.1** → log ind → **Network Map** → **Clients**
   (eller ASUS Router-appen → **Devices**). Find en enhed, der hedder noget med *tinkerboard* eller *armbian*.
4. Skriv IP-adressen ned, fx `192.168.50.42`.
5. **Fast adresse (anbefalet):** i routeren under **LAN** → **DHCP Server** → **Manually Assigned IP**, tilføj boardet,
   så det altid får den samme adresse. Ellers kan adressen skifte efter en strømafbrydelse.

## 5. Første login

Åbn **PowerShell** på PC'en og skriv (med din IP):

```powershell
ssh root@192.168.50.42
```

1. Skriv `yes`, når den spørger om "fingerprint".
2. Adgangskoden er **1234** første gang.
3. Armbian beder dig nu om:
   - **en ny adgangskode til root** – vælg en stærk, og gem den i din adgangskode-manager,
   - **dit eget brugernavn**, fx `nikolaj`, og en adgangskode til det,
   - eventuelt sprog/tidszone – vælg *Europe/Copenhagen*, hvis den spørger.
4. Skriv `exit` for at logge ud.

## 6. Giv Claude adgang med en SSH-nøgle

Claude logger ind med en nøgle i stedet for en adgangskode. Kør i PowerShell på PC'en
(laver kun en nøgle, hvis du ikke allerede har en – tryk **Enter** ved alle spørgsmål):

```powershell
if (-not (Test-Path $env:USERPROFILE\.ssh\id_ed25519.pub)) { ssh-keygen -t ed25519 -f $env:USERPROFILE\.ssh\id_ed25519 }
```

Kopiér så nøglen til boardet (skift brugernavn og IP til dine). Den spørger én gang efter adgangskoden til din bruger:

```powershell
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh nikolaj@192.168.50.42 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
```

Test, at det virker uden adgangskode:

```powershell
ssh nikolaj@192.168.50.42 "cat /proc/device-tree/model; uname -m"
```

Den skal svare med modellen (fx *ASUS Tinker Board S*) og `armv7l` eller `aarch64` – **uden** at spørge om adgangskode.

## 7. Sig til Claude

Skriv i chatten: **"Boardet kører på 192.168.50.42, brugeren hedder nikolaj"** (med dine værdier).
Så sætter Claude resten op (issue #1086): Docker, firewall, at man kun kan logge ind med nøgle, og automatiske
sikkerhedsopdateringer. Derefter kommer Løfts server og database på (#1087).

## Hvis noget driller

- **Boardet dukker ikke op i routeren:** tjek at den lille grønne lampe ved netværksstikket blinker. Prøv et andet kabel
  eller en anden port. Flash kortet igen, hvis den røde lampe lyser, men intet sker.
- **`ssh` siger "Connection refused":** vent et minut mere – første opstart er ikke færdig.
- **`ssh` siger "REMOTE HOST IDENTIFICATION HAS CHANGED"** (fx efter du har flashet igen): kør
  `ssh-keygen -R 192.168.50.42` og prøv igen.
- **Boardet genstarter af sig selv:** strømforsyningen er for svag. Brug en på mindst 3 A.
