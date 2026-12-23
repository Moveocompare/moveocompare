// Point d'entrée navigateur : expose le moteur sous window.MC_PRICING (formulaire, calculateur, exemples)
import { MC_PRICING } from './tarifs';
(window as unknown as { MC_PRICING: typeof MC_PRICING }).MC_PRICING = MC_PRICING;
