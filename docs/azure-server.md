# Løft på din egen server (Azure for Students)

Denne guide er til dig, ejeren. Du gør kun de dele, der kræver din konto – resten sætter Claude op.
Det tager ca. 30 minutter. Der skal **ikke** bruges kreditkort, og intet koster penge, så længe du følger guiden.

> Send aldrig adgangskoder, nøgler eller koder til Claude eller i et issue. Claude skal kun have **DNS-navnet** (trin 2.9).

## Det får du gratis – og grænserne

Tjek altid de aktuelle tal i **Education**-hubben i Azure-portalen (tallene her er fra december 2026).

- **100 $ i kredit**, gyldig i 12 måneder. Ingen kreditkort.
- **Gratis de første 12 måneder:** 750 timer om måneden af en lille VM (B1s, B2pts v2 eller B2ats v2) – det er nok til én server, der kører hele måneden – og 2 diske på 64 GB (P6 SSD).
- Nogle små ting (fx den offentlige IP-adresse og ekstra datatrafik) er ikke dækket af de gratis timer og trækkes fra kreditten. Det er småbeløb.
- Serveren har ca. 1 GB RAM. Det er nok til Løft (database + API + HTTPS).

**Når kreditten er brugt, eller de 12 måneder er gået:** abonnementet slås fra. Serveren stopper, og appen
kan ikke synkronisere – men **appen virker stadig offline**, og dine træninger ligger stadig på telefonen.
Data på serveren bliver gemt, men kan ikke nås, før du forlænger. Du kan forlænge én gang om året, mens du er
studerende (omkring datoen, hvor du oprettede dig). Ubrugt kredit følger ikke med.
Serveren tager også en backup hver nat, så data kan flyttes til en anden server (fx en Raspberry Pi) senere.

## 1. Aktivér Azure for Students

1. Gå til **azure.microsoft.com/free/students** og tryk **Start free**.
2. Log ind med din skole-mail og bekræft, at du er studerende.
3. Når du er inde i **Azure-portalen** (portal.azure.com), skriv **Education** i søgefeltet øverst og åbn den.
4. Under **Overview** kan du se din kredit (fx "$100.00 remaining") og hvornår den udløber. Skriv datoen ned.

## 2. Opret serveren (VM)

1. Skriv **Virtual machines** i søgefeltet øverst, åbn den, og tryk **+ Create** → **Azure virtual machine**.
2. Fanen **Basics**:
   - **Subscription:** *Azure for Students*.
   - **Resource group:** tryk **Create new** og skriv `loeft`.
   - **Virtual machine name:** `loeft`.
   - **Region:** *(Europe) West Europe* eller *(Europe) North Europe*.
   - **Availability options:** *No infrastructure redundancy required*.
   - **Security type:** lad standarden stå.
   - **Image:** *Ubuntu Server 24.04 LTS – x64 Gen2*.
   - **Size:** tryk **See all sizes** og vælg **B1s**. Står der "Free services eligible", er den rigtig.
     Kan du ikke vælge B1s, så vælg **B2pts v2** eller **B2ats v2** (husk at vælge et *Arm64*-image til B2pts v2).
3. Stadig på **Basics**, under **Administrator account**:
   - **Authentication type:** *SSH public key*.
   - **Username:** `azureuser`.
   - **SSH public key source:** *Generate new key pair*, **Key pair name:** `loeft_key`.
4. Under **Inbound port rules**: **Public inbound ports:** *Allow selected ports*, og vælg **SSH (22)**, **HTTP (80)** og **HTTPS (443)**.
5. Fanen **Disks:** **OS disk type:** *Standard SSD* eller *Premium SSD* (P6 / 64 GB er gratis). Lad resten stå.
6. Fanen **Management:** slå **Enable auto-shutdown** **fra** (serveren skal køre hele tiden).
7. Tryk **Review + create**, tjek at der står *Validation passed*, og tryk **Create**.
8. Der kommer et vindue **Generate new key pair**: tryk **Download private key and create resource**.
   Gem filen `loeft_key.pem` et sikkert sted. **Del den aldrig med nogen.**
9. Når den er færdig, tryk **Go to resource**. Ud for **DNS name** står *Not configured* – tryk på det:
   - **DNS name label:** fx `loeft-dit-navn` (kun små bogstaver, tal og bindestreg).
   - Tryk **Save**. Dit DNS-navn er nu fx `loeft-dit-navn.westeurope.cloudapp.azure.com`. **Det er det, Claude skal have.**

## 3. Sæt en budget-alarm

Så får du en mail, før noget kan blive overraskende.

1. Skriv **Cost Management** i søgefeltet og åbn **Cost Management + Billing** → **Cost Management** → **Budgets**.
2. Tryk **+ Add**. **Name:** `loeft`, **Reset period:** *Monthly*, **Amount:** `5`. Tryk **Next**.
3. Under **Alert conditions:** *Actual*, **% of budget** `80`. Skriv din mail under **Alert recipients**. Tryk **Create**.
4. Tjek en gang om måneden i **Education** → **Overview**, hvor meget kredit der er tilbage.

## 4. Log ind på serveren og start Claude

På en Mac eller Linux, i **Terminal** (på Windows: **PowerShell**), i den mappe hvor `loeft_key.pem` ligger:

1. Kun Mac/Linux: `chmod 400 loeft_key.pem`
2. Log ind: `ssh -i loeft_key.pem azureuser@DIT-DNS-NAVN` (skriv `yes`, første gang den spørger).
3. Installér Claude Code: `curl -fsSL https://claude.ai/install.sh | bash`, og luk og åbn forbindelsen igen (`exit` og trin 2).
4. Start: `claude` og log ind, som den beder om. Skriv derefter `/exit`.
5. Start fjernstyring: `claude remote-control`. Lad vinduet stå åbent.
6. Skriv i issue #874 (eller til Claude): *"Serveren kører: DIT-DNS-NAVN"*. **Kun DNS-navnet – ingen koder.**

Resten (Docker, HTTPS, database og backup) sætter Claude op.

## 5. Forbind appen (når Claude siger, serveren svarer)

Claude kan ikke selv ændre repoets indstillinger, så det sidste klik er dit:

1. På GitHub: åbn repoet → **Settings** → **Secrets and variables** → **Actions** → fanen **Variables**.
2. Tryk **New repository variable**. **Name:** `LOEFT_API_URL`, **Value:** `https://DIT-DNS-NAVN`. Tryk **Add variable**.
3. Sig til Claude, så bygges siden igen. Derefter kan du under **Profil → Konto** oprette en konto og synkronisere.

Brug en anden e-mail (en testkonto), når du prøver testversionen, så testdata aldrig blandes med dine rigtige træninger.

## Hvis noget går galt

- **"Size not available":** prøv den anden europæiske region eller B2ats v2.
- **Kan ikke logge ind med ssh:** tjek at port 22 er åben under VM'ens **Networking** → **Network settings**.
- **Vil du stoppe det hele:** slet ressourcegruppen `loeft` (**Resource groups** → `loeft` → **Delete resource group**). Så stopper alt forbrug.
