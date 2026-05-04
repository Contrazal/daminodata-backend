const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importEstablishments() {
  console.log('🚀 Import des établissements (adresses détaillées)...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-establishments.js <chemin_fichier.csv>');
    process.exit(1);
  }
  
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let updated = 0;
  let notFound = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) {
      isFirstLine = false;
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
    
    const neq = clean[0];           // NEQ
    const isPrincipal = clean[2];   // IND_ETAB_PRINC (O/N)
    const address1 = clean[6];      // LIGN1_ADR
    const address2 = clean[7];      // LIGN2_ADR
    const city = clean[7]?.split(',')[0]?.trim();  // Ville dans LIGN2_ADR
    const postalCode = clean[9];    // CODE_POSTAL
    const industryCode = clean[10]; // COD_ACT_ECON
    const industryDesc = clean[11]; // DESC_ACT_ECON_ETAB
    const establishmentName = clean[19]; // NOM_ETAB
    
    if (!neq || neq === '') continue;
    
    // Ne prendre que l'établissement principal
    if (isPrincipal !== 'O') continue;
    
    // Chercher l'entreprise par NEQ
    const company = await Company.findOne({ where: { businessNumber: neq } });
    
    if (company) {
      let updatedFields = false;
      
      // Mettre à jour l'adresse si plus précise
      if (address1 && (!company.address || company.address === '')) {
        company.address = address1;
        if (address2) company.address += ', ' + address2;
        updatedFields = true;
      }
      
      // Mettre à jour la ville
      if (city && (!company.city || company.city === '')) {
        company.city = city;
        updatedFields = true;
      }
      
      // Mettre à jour le code postal
      if (postalCode && (!company.postalCode || company.postalCode === '')) {
        company.postalCode = postalCode;
        updatedFields = true;
      }
      
      // Mettre à jour le secteur d'activité
      if (industryCode && (!company.industryCode || company.industryCode === '')) {
        company.industryCode = industryCode;
        company.industryName = industryDesc;
        updatedFields = true;
      }
      
      if (updatedFields) {
        company.dataCompletenessScore = company.calculateCompletenessScore();
        await company.save();
        updated++;
        
        if (updated % 100 === 0) {
          console.log(`📊 Mises à jour: ${updated} | Non trouvés: ${notFound}`);
        }
      }
    } else {
      notFound++;
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ MISE À JOUR');
  console.log('='.repeat(50));
  console.log(`✅ Entreprises mises à jour: ${updated}`);
  console.log(`❌ Non trouvées: ${notFound}`);
  
  await sequelize.close();
}

importEstablishments();