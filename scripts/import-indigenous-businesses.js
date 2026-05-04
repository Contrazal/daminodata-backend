const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importIndigenousBusinesses() {
  console.log('🚀 Import des entreprises autochtones certifiées...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\myfilename-fra.csv";  // ← À adapter
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 50;
  
  // Mapping des provinces (français -> code)
  const provinceMap = {
    'Alberta': 'AB', 'Colombie-Britannique': 'BC', 'Manitoba': 'MB',
    'Nouveau-Brunswick': 'NB', 'Terre-Neuve-et-Labrador': 'NL',
    'Nouvelle-Écosse': 'NS', 'Ontario': 'ON', 'Île-du-Prince-Édouard': 'PE',
    'Québec': 'QC', 'Saskatchewan': 'SK', 'Territoires Du Nord-Ouest': 'NT',
    'Nunavut': 'NU', 'Yukon': 'YT'
  };
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    
    // Index des colonnes
    const tradeName = clean[3];      // Nom commercial
    const legalName = clean[4];      // Dénomination sociale
    const email = clean[5];          // Courriel
    const phone = clean[6];          // Téléphone
    const website = clean[8];        // URL
    const city = clean[9];           // Ville
    const provinceFr = clean[10];    // Province
    const address1 = clean[11];      // Addresse 1
    const address2 = clean[12];      // Addresse 2
    const postalCode = clean[13];    // Code Postal
    const description = clean[14];   // Description
    const naicsCodes = clean[16];    // Codes SCIAN
    
    // Prendre le nom (priorité au nom commercial)
    let name = tradeName;
    if (!name || name === '' || name === '..') {
      name = legalName;
    }
    if (!name || name === '' || name === '..') {
      skipped++;
      continue;
    }
    
    // Nettoyer le nom (enlever les caractères bizarres)
    name = name.replace(//g, "'").replace(/[^\w\s\-\'\.&]/g, '').trim();
    
    // Extraire le premier code SCIAN
    let naicsCode = null;
    let industryName = null;
    if (naicsCodes && naicsCodes !== ' - ' && naicsCodes !== ' - ,') {
      const match = naicsCodes.match(/(\d{6})/);
      if (match) {
        naicsCode = match[1];
      }
      // Extraire la description
      const descMatch = naicsCodes.match(/[A-Za-z].*?(?=\||$)/);
      if (descMatch) {
        industryName = descMatch[0].substring(0, 200);
      }
    }
    
    const province = provinceMap[provinceFr] || (provinceFr && provinceFr.substring(0, 2).toUpperCase());
    
    // Construire l'adresse complète
    let fullAddress = address1;
    if (address2 && address2 !== '') fullAddress += ', ' + address2;
    
    const company = {
      legalName: name.substring(0, 255),
      tradeName: tradeName !== legalName ? tradeName?.substring(0, 255) : null,
      industryCode: naicsCode,
      industryName: industryName || 'Entreprise autochtone certifiée',
      address: fullAddress && fullAddress !== '..' ? fullAddress.substring(0, 500) : null,
      city: city && city !== '..' ? city : null,
      province: province || null,
      postalCode: postalCode && postalCode !== '..' ? postalCode : null,
      website: website && website !== '..' ? website : null,
      email: email && email !== '..' ? email : null,
      phone: phone && phone !== '..' ? phone : null,
      legalStatus: 'Active',
      dataCompletenessScore: 75,
      description: description ? description.substring(0, 1000) : null,
    };
    
    // Bonus pour les entreprises avec plus d'informations
    if (company.email) company.dataCompletenessScore += 10;
    if (company.website) company.dataCompletenessScore += 5;
    if (company.description) company.dataCompletenessScore += 10;
    
    // Vérifier les doublons
    const existing = await Company.findOne({
      where: { 
        legalName: company.legalName,
        city: company.city,
        province: company.province
      }
    });
    
    if (existing) {
      skipped++;
      continue;
    }
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      for (const comp of batch) {
        try {
          await Company.create(comp);
          imported++;
        } catch (err) {
          skipped++;
        }
      }
      console.log(`📊 Importés: ${imported} | Ignorés: ${skipped}`);
      batch = [];
    }
  }
  
  // Dernier lot
  for (const comp of batch) {
    try {
      await Company.create(comp);
      imported++;
    } catch (err) {
      skipped++;
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT ENTREPRISES AUTOCHTONES');
  console.log('='.repeat(50));
  console.log(`✅ Entreprises importées: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importIndigenousBusinesses();