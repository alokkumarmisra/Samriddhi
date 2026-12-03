import heroImg from '../assets/images/hero_varanasi_ghats_1796308898399.jpg';
import charDhamImg from '../assets/images/pkg_char_dham_1796308898361.jpg';
import royalRajasthanImg from '../assets/images/pkg_royal_rajasthan_1796308898391.jpg';
import himalayanEscapeImg from '../assets/images/pkg_himalayan_escape_1796308898885.jpg';
import keralaBackwatersImg from '../assets/images/pkg_kerala_backwaters_1796308899551.jpg';
import familyTourImg from '../assets/images/about_family_india_tour_1796308899777.jpg';
import fleetMpvImg from '../assets/images/fleet_mpv_tourer_1795459462936.jpg';
import fleetSedanImg from '../assets/images/fleet_executive_sedan_1795459462486.jpg';
import fleetVanImg from '../assets/images/fleet_luxury_van_1795459462939.jpg';
import agencyEmblemImg from '../assets/images/agency_default_emblem_1795459461912.jpg';
import type { MediaSlotId } from '../utils/websiteCatalog';

export const mediaAssetLookup: Partial<Record<MediaSlotId, string>> = {
  hero: heroImg,
  'char-dham': charDhamImg,
  'royal-rajasthan': royalRajasthanImg,
  'himalayan-escape': himalayanEscapeImg,
  'kerala-backwaters': keralaBackwatersImg,
  'family-tour': familyTourImg,
  'fleet-mpv': fleetMpvImg,
  'fleet-sedan': fleetSedanImg,
  'fleet-van': fleetVanImg,
  emblem: agencyEmblemImg,
};
