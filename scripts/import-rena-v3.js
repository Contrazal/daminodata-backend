const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENAv3() {
  console.log('🚀 Import RENA v3 - format point-virgule...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Liste_rena.csv";
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let updated = 0;
  let errors = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier RENA (saut en-tête)...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Séparateur = point-virgule
    const parts = line.split(';');
    
    const neq = parts[0]?.trim();
    let companyName = parts[1]?.trim();
    const address = parts[2]?.trim();
    const endDate = parts[8]?.trim();      // Fin inadmissibilité
    const infraction = parts[9]?.trim();    // Infraction
    const decision = parts[10]?.trim();     // Décision AMP
    const info = parts[11]?.trim();         // Informations complémentaires
    const category = parts[12]?.trim();     // Catégorie
    
    if (!neq || !companyName) {
      errors++;
      continue;
    }
    
    // Construire la raison complète
    let reason = '';
    if (infraction && infraction !== '') {
      reason = infraction;
    }
    if (decision && decision !== '') {
      reason = reason ? `${reason} | ${decision}` : decision;
    }
    if (info && info !== '') {
      reason = reason ? `${reason} | ${info}` : info;
    }
    
    // Nettoyer le nom de l'entreprise
    let cleanName = companyName;
    if (cleanName.length > 100 || cleanName.match(/[A-Z][0-9][A-Z]/)) {
      cleanName = `Entreprise ${neq}`;
    }
    cleanName = cleanName.replace(/[^\w\s\-\'\.&éèêëàâôîïçûüÿ]/g, '').substring(0, 255);
    
    // Vérifier si l'entreprise existe
    let existing = await Company.findOne({ where: { businessNumber: neq } });
    
    if (existing) {
      // Mise à jour
      existing.legalStatus = 'Non admissible';
      if (reason) existing.legalStatusReason = reason.substring(0, 1000);
      if (endDate && endDate !== '') existing.legalStatusDate = endDate;
      if (category && category !== '') existing.legalStatusCategory = category;
      existing.dataCompletenessScore = Math.max(existing.dataCompletenessScore || 0, 60);
      await existing.save();
      updated++;
      if (updated % 50 === 0) console.log(`📊 Mis à jour: ${updated}`);
    } else {
      // Nouvelle entreprise
      try {
        const company = {
          legalName: cleanName,
          businessNumber: neq,
          address: address ? address.substring(0, 500) : null,
          legalStatus: 'Non admissible',
          legalStatusReason: reason ? reason.substring(0, 1000) : null,
          legalStatusDate: endDate || null,
          legalStatusCategory: category || null,
          province: 'QC',
          dataCompletenessScore: 60,
        };
        
        // Extraire ville de l'adresse
        if (address) {
          const cityMatch = address.match(/([A-ZÀ-ÖØ-öø-ÿ\s\-]+?),/i);
          if (cityMatch) company.city = cityMatch[1].trim();
          const postalMatch = address.match(/[A-Z][0-9][A-Z][0-9][A-Z][0-9]/i);
          if (postalMatch) company.postalCode = postalMatch[0];
        }
        
        await Company.create(company);
        imported++;
        if (imported % 50 === 0) console.log(`📊 Importés: ${imported}`);
      } catch (err) {
        errors++;
      }
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT RENA v3');
  console.log('='.repeat(50));
  console.log(`✅ Nouvelles entreprises: ${imported}`);
  console.log(`🔄 Entreprises mises à jour: ${updated}`);
  console.log(`❌ Erreurs: ${errors}`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  
  const renaCount = await Company.count({ where: { legalStatus: 'Non admissible' } });
  console.log(`⚠️ Entreprises non admissibles: ${renaCount}`);
  
  // Afficher un exemple
  const example = await Company.findOne({ 
    where: { legalStatus: 'Non admissible', legalStatusReason: { [Op.ne]: null } },
    attributes: ['legalName', 'legalStatusReason', 'legalStatusCategory']
  });
  if (example) {
    console.log('\n📋 Exemple d\'infraction enregistrée:');
    console.log(`  Entreprise: ${example.legalName}`);
    console.log(`  Raison: ${example.legalStatusReason?.substring(0, 100)}...`);
    console.log(`  Catégorie: ${example.legalStatusCategory}`);
  }
  
  await sequelize.close();
}

importRENAv3();