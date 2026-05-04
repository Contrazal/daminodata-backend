const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENAFixed() {
  console.log('🚀 Import RENA (version corrigée)...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Liste_rena.csv";
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let updated = 0;
  let errors = 0;
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier RENA...');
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
    
    const neq = clean[0];
    let legalName = clean[1];
    const address = clean[2];
    const endDate = clean[7];
    const infraction = clean[8];
    const category = clean[11];
    
    if (!neq || !legalName) {
      errors++;
      continue;
    }
    
    // Nettoyer le nom de l'entreprise (enlever les parties indésirables)
    // Si le nom contient une adresse (code postal), on le nettoie
    if (legalName.match(/[A-Z][0-9][A-Z]/) || legalName.length > 100) {
      // Chercher un nom valide dans l'adresse
      const addressMatch = address?.match(/^([^,]+)/);
      if (addressMatch && addressMatch[1].length < 60) {
        legalName = addressMatch[1];
      } else {
        legalName = `Entreprise ${neq}`;
      }
    }
    
    // Nettoyer le nom des caractères bizarres
    legalName = legalName.replace(/[^\w\s\-\'\.&éèêëàâôîïçûüÿ]/g, '').trim();
    
    if (legalName.length < 3) {
      legalName = `Entreprise ${neq}`;
    }
    
    // Vérifier si l'entreprise existe déjà par NEQ
    let existing = await Company.findOne({ where: { businessNumber: neq } });
    
    if (existing) {
      // Mettre à jour
      existing.legalStatus = 'Non admissible';
      if (infraction) existing.legalStatusReason = infraction.substring(0, 500);
      if (endDate) existing.legalStatusDate = endDate;
      if (category) existing.legalStatusCategory = category;
      if (address && !existing.address) existing.address = address.substring(0, 500);
      await existing.save();
      updated++;
      if (updated % 10 === 0) console.log(`📊 Mis à jour: ${updated}`);
    } else {
      // Créer une nouvelle entrée
      try {
        const company = {
          legalName: legalName.substring(0, 255),
          businessNumber: neq,
          address: address ? address.substring(0, 500) : null,
          legalStatus: 'Non admissible',
          legalStatusReason: infraction ? infraction.substring(0, 500) : null,
          legalStatusDate: endDate || null,
          legalStatusCategory: category || null,
          province: 'QC',
          dataCompletenessScore: 50,
        };
        
        // Extraire la ville de l'adresse
        if (address) {
          const cityMatch = address.match(/([A-ZÀ-ÖØ-öø-ÿ\s\-]+?),/i);
          if (cityMatch) company.city = cityMatch[1].trim();
          const postalMatch = address.match(/[A-Z][0-9][A-Z][0-9][A-Z][0-9]/i);
          if (postalMatch) company.postalCode = postalMatch[0];
        }
        
        await Company.create(company);
        imported++;
        if (imported % 10 === 0) console.log(`📊 Importés: ${imported}`);
      } catch (err) {
        errors++;
      }
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT RENA (CORRIGÉ)');
  console.log('='.repeat(50));
  console.log(`✅ Nouvelles entreprises: ${imported}`);
  console.log(`🔄 Entreprises mises à jour: ${updated}`);
  console.log(`❌ Erreurs: ${errors}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises: ${total}`);
  
  // Vérification des mis à jour
  const renaCount = await Company.count({ where: { legalStatus: 'Non admissible' } });
  console.log(`⚠️ Entreprises non admissibles: ${renaCount}`);
  
  await sequelize.close();
}

importRENAFixed();