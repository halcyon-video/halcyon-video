import { domeCanopies } from './fixtures/dome-canopy';
import { TwinCrtTower } from './twin-crt-tower';
import { GumballMachine } from './fixtures/gumball-machine';
import { Clubhouse } from './fixtures/clubhouse';
import { ChildrenChair } from './fixtures/children-chair';
import { DepartmentArch } from './fixtures/department-arch';
import { QueueVitrine } from './fixtures/queue-vitrine';
import { CatalogPodium } from './fixtures/catalog-podium';
import { SellThroughTable } from './fixtures/sell-through-table';
import { cardMerchandiser } from './fixtures/card-merchandiser';
import { CounterApparel } from './fixtures/counter-apparel';
import { RopeStanchions } from './fixtures/rope-stanchions';
import { ReleaseCart } from './fixtures/release-cart';
import { CustomerInformationTerminal } from './fixtures/customer-information-terminal';
import { FixturePlacement } from './store-layout';
import { FixtureContext } from './fixtures';
import { FourSidedDisplay } from './fixtures/four-sided-display';
import {
  CandyDisplay,
  PreviouslyViewedBin,
  TapeRewinder,
  TapeCleanerDisplay
} from './fixtures/period-fixtures';
import { GameSection } from './fixtures/game-section';
import { BargainBin } from './fixtures/bargain-bin';
import { CollectionEndcap } from './fixtures/collection-endcap';
import { AisleEndBase } from './fixtures/aisle-end-base';
import { GoldClamshellDisplay } from './fixtures/gold-clamshell';
import { PvDrapeTable } from './fixtures/pv-drape-table';
import { ComingSoonLetterboard } from './fixtures/coming-soon-letterboard';
import { TipJar } from './fixtures/tip-jar';
import { MirrorColumn } from './fixtures/mirror-column';
import { CurtainedAlcove } from './fixtures/curtained-alcove';
import { PottedPlant } from './fixtures/potted-plant';
import { WallTrackBoard } from './fixtures/wall-track-board';
import { AcrylicPopcornBin } from './fixtures/acrylic-popcorn-bin';
import { RotatingMerchandiser } from './fixtures/rotating-merchandiser';
import { TwoDoorCooler } from './fixtures/two-door-cooler';
import { ChestFreezer } from './fixtures/chest-freezer';
import { CandyWallGondola } from './fixtures/candy-wall-gondola';
import { NowShowingLightbox } from './fixtures/now-showing-lightbox';
import { SecondaryServiceCounter } from './fixtures/secondary-service-counter';

import { fixtureFactory, registerFixtureKind, type PlacedFixture } from './fixture-kinds';
export { registerFixtureKind, listFixtureKinds, type PlacedFixture, type FixtureFactory } from './fixture-kinds';

export function createFixture(placement: FixturePlacement, ctx: FixtureContext): PlacedFixture {
  const factory = fixtureFactory(placement.kind);
  if (!factory) {
    throw new Error(`Unknown fixture kind: ${placement.kind}`);
  }
  const clonedPlacement: FixturePlacement = {
    ...placement,
    position: { ...placement.position },
    options: placement.options ? { ...placement.options } : undefined
  };
  return factory(clonedPlacement, ctx);
}

import { TapeCleanerSidekick } from './fixtures/tape-cleaner-sidekick';

// Statically register standard/default fixture kinds
registerFixtureKind('four-sided-display', (placement, ctx) => new FourSidedDisplay(placement, ctx));
registerFixtureKind('dome-canopy', domeCanopies);
registerFixtureKind('sale-pyramid', (placement, ctx) => new FourSidedDisplay(placement, ctx));
// CandyDisplay owns the optional 1993 cardboard wing and shared stock/selection.
registerFixtureKind('candy-display', (placement, ctx) => new CandyDisplay(placement, ctx));
registerFixtureKind('previously-viewed-bin', (placement, ctx) => new PreviouslyViewedBin(placement, ctx));
registerFixtureKind('tape-rewinder', (placement, ctx) => new TapeRewinder(placement, ctx));
registerFixtureKind('tape-cleaner-display', (placement, ctx) => new TapeCleanerDisplay(placement, ctx));
registerFixtureKind('tape-cleaner-sidekick', (placement, ctx) => new TapeCleanerSidekick(placement, ctx));
registerFixtureKind('game-section', (placement, ctx) => new GameSection(placement, ctx));
registerFixtureKind('bargain-bin', (placement, ctx) => new BargainBin(placement, ctx));
registerFixtureKind('collection-endcap', (placement, ctx) => new CollectionEndcap(placement, ctx));
registerFixtureKind('gold-clamshell', (placement, ctx) => new GoldClamshellDisplay(placement, ctx));
registerFixtureKind('pv-drape-table', (placement, ctx) => new PvDrapeTable(placement, ctx));
registerFixtureKind('coming-soon-letterboard', (placement, ctx) => new ComingSoonLetterboard(placement, ctx));
registerFixtureKind('tip-jar', (placement, ctx) => new TipJar(placement, ctx));
registerFixtureKind('mirror-column', (placement, ctx) => new MirrorColumn(placement, ctx));
registerFixtureKind('curtained-alcove', (placement, ctx) => new CurtainedAlcove(placement, ctx));
registerFixtureKind('potted-plant', (placement, ctx) => new PottedPlant(placement, ctx));
registerFixtureKind('wall-track-board', (placement, ctx) => new WallTrackBoard(placement, ctx));

registerFixtureKind('release-cart', (placement, ctx) => new ReleaseCart(placement, ctx));
registerFixtureKind('customer-information-terminal', (placement, ctx) => new CustomerInformationTerminal(placement, ctx));

registerFixtureKind('rope-stanchions', (placement, ctx) => new RopeStanchions(placement, ctx));

registerFixtureKind('sell-through-table', (placement, ctx) => new SellThroughTable(placement, ctx));
registerFixtureKind('card-merchandiser', cardMerchandiser);
registerFixtureKind('counter-apparel', (placement, ctx) => new CounterApparel(placement, ctx));

registerFixtureKind('catalog-podium', (placement, ctx) => new CatalogPodium(placement, ctx));

registerFixtureKind('queue-vitrine', (placement, ctx) => new QueueVitrine(placement, ctx));

registerFixtureKind('department-arch', (placement, ctx) => new DepartmentArch(placement, ctx));

registerFixtureKind('children-chair', (placement, ctx) => new ChildrenChair(placement, ctx));

registerFixtureKind('clubhouse', (placement, ctx) => new Clubhouse(placement, ctx));

registerFixtureKind('acrylic-popcorn-bin', (placement, ctx) => new AcrylicPopcornBin(placement, ctx));
registerFixtureKind('rotating-merchandiser', (placement, ctx) => new RotatingMerchandiser(placement, ctx));
registerFixtureKind('two-door-cooler', (placement, ctx) => new TwoDoorCooler(placement, ctx));
registerFixtureKind('chest-freezer', (placement, ctx) => new ChestFreezer(placement, ctx));
registerFixtureKind('candy-wall-gondola', (placement, ctx) => new CandyWallGondola(placement, ctx));
registerFixtureKind('secondary-service-counter', (placement, ctx) => new SecondaryServiceCounter(placement, ctx));

registerFixtureKind('now-showing-lightbox', (placement, ctx) => new NowShowingLightbox(placement, ctx));

registerFixtureKind('gumball-machine', (placement, ctx) => new GumballMachine(placement, ctx));

registerFixtureKind('twin-crt-tower', (placement, ctx) => new TwinCrtTower(placement, ctx));

registerFixtureKind('aisle-end-base', (placement, ctx) => new AisleEndBase(placement, ctx));
