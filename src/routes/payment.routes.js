const express = require('express');
const router = express.Router();
const Stripe = require('stripe');
const { authMiddleware } = require('../middleware/auth');
const User = require('../models/User');
const Subscription = require('../models/Subscription');

// Initialiser Stripe avec votre clé
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Créer une session de paiement
router.post('/create-checkout-session', authMiddleware, async (req, res) => {
  try {
    const { priceId, successUrl, cancelUrl } = req.body;
    
    console.log('🔧 Création session pour priceId:', priceId);
    
    // Créer ou récupérer le customer Stripe
    let customerId = req.user.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: req.user.email,
        name: `${req.user.firstName} ${req.user.lastName}`,
        metadata: { userId: req.user.id }
      });
      customerId = customer.id;
      await req.user.update({ stripeCustomerId: customerId });
    }
    
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      mode: 'subscription',
      success_url: successUrl || `${process.env.FRONTEND_URL}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl || `${process.env.FRONTEND_URL}/pricing`,
      metadata: { userId: req.user.id }
    });
    
    res.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('❌ Erreur Stripe:', error.message);
    res.status(500).json({ message: error.message });
  }
});

// Webhook Stripe (body brut)
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;
  
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error(`❌ Webhook Error: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }
  
  console.log(`📡 Événement reçu: ${event.type}`);
  
  switch (event.type) {
    case 'checkout.session.completed':
      const session = event.data.object;
      const userId = session.metadata.userId;
      const user = await User.findByPk(userId);
      
      if (user) {
        // Récupérer l'abonnement Stripe
        const subscription = await stripe.subscriptions.retrieve(session.subscription);
        
        // Créer l'abonnement dans notre DB
        await Subscription.create({
          userId: user.id,
          stripeCustomerId: session.customer,
          stripeSubscriptionId: subscription.id,
          stripePriceId: subscription.items.data[0].price.id,
          status: subscription.status,
          currentPeriodStart: new Date(subscription.current_period_start * 1000),
          currentPeriodEnd: new Date(subscription.current_period_end * 1000),
        });
        
        // Mettre à jour l'utilisateur
        user.subscriptionStatus = 'active';
        user.subscriptionEndDate = new Date(subscription.current_period_end * 1000);
        user.credits += 1000;
        await user.save();
        
        console.log(`✅ Abonnement créé pour ${user.email}`);
      }
      break;
      
    case 'invoice.payment_succeeded':
      const invoice = event.data.object;
      const subscriptionId = invoice.subscription;
      const sub = await Subscription.findOne({ where: { stripeSubscriptionId: subscriptionId } });
      
      if (sub) {
        const user = await User.findByPk(sub.userId);
        user.credits += 1000;
        await user.save();
        console.log(`✅ Crédits ajoutés pour ${user.email}`);
      }
      break;
      
    case 'customer.subscription.deleted':
      const canceledSub = event.data.object;
      const canceledSubscription = await Subscription.findOne({ where: { stripeSubscriptionId: canceledSub.id } });
      
      if (canceledSubscription) {
        canceledSubscription.status = 'canceled';
        await canceledSubscription.save();
        
        const user = await User.findByPk(canceledSubscription.userId);
        user.subscriptionStatus = 'expired';
        await user.save();
        console.log(`❌ Abonnement annulé pour ${user.email}`);
      }
      break;
  }
  
  res.json({ received: true });
});

// Récupérer le statut de l'abonnement
router.get('/subscription-status', authMiddleware, async (req, res) => {
  try {
    const subscription = await Subscription.findOne({
      where: { userId: req.user.id, status: 'active' },
      order: [['createdAt', 'DESC']]
    });
    
    res.json({
      hasActiveSubscription: !!subscription,
      subscription,
      user: {
        credits: req.user.credits,
        subscriptionStatus: req.user.subscriptionStatus,
        subscriptionEndDate: req.user.subscriptionEndDate
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Annuler l'abonnement
router.post('/cancel-subscription', authMiddleware, async (req, res) => {
  try {
    const subscription = await Subscription.findOne({
      where: { userId: req.user.id, status: 'active' }
    });
    
    if (subscription) {
      await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
        cancel_at_period_end: true
      });
      subscription.cancelAtPeriodEnd = true;
      await subscription.save();
    }
    
    res.json({ message: 'Abonnement annulé à la fin de la période' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;