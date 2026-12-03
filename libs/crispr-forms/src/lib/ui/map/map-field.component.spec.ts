import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { GoogleMap, MapGeocoder } from '@angular/google-maps';
import { of } from 'rxjs';
import { ControlType, MapFieldConfig, TftMapMarker } from '../../utils';
import { MapFieldComponent } from './map-field.component';

describe('MapFieldComponent', () => {
  let component: MapFieldComponent;
  let fixture: ComponentFixture<MapFieldComponent>;

  const config: MapFieldConfig = {
    controlName: 'location',
    controlType: ControlType.MAP,
    label: 'Location',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapFieldComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MapFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput(
      'group',
      new FormGroup({ location: new FormControl(null) })
    );
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

/**
 * The map's state, without its template: opening the real template renders `google-map`, which needs the
 * Google Maps API. The geocoder is stubbed, so a search resolves synchronously to `geocodedCenter`.
 */
describe('MapFieldComponent state', () => {
  /** GoogleMap's own default center (@angular/google-maps 21) */
  const GOOGLE_MAP_DEFAULT_CENTER = { lat: 37.421995, lng: -122.084092 };
  const optionsCenter = { lat: 1, lng: 1 };
  const configCenter = { lat: 2, lng: 2 };
  const searchedCenter = { lat: 3, lng: 3 };

  let component: MapFieldComponent;
  let fixture: ComponentFixture<MapFieldComponent>;
  /** The center the stubbed geocoder finds for a search, or undefined for a search that finds no place */
  let geocodedCenter: google.maps.LatLngLiteral | undefined;

  const baseConfig: MapFieldConfig = {
    controlName: 'location',
    controlType: ControlType.MAP,
    label: 'Location',
  };

  // stubs: the component reads only placePrediction.text.text of a suggestion, and passes the map through to markers()
  const suggestion = (text: string) =>
    ({
      placePrediction: { text: { text } },
    } as unknown as google.maps.places.AutocompleteSuggestion);
  const stubMap = {} as unknown as GoogleMap;

  function create(config: MapFieldConfig) {
    TestBed.configureTestingModule({
      imports: [MapFieldComponent],
      providers: [
        {
          provide: MapGeocoder,
          useValue: {
            geocode: () =>
              of({
                status: 'OK',
                results: geocodedCenter
                  ? [
                      {
                        geometry: {
                          location: { toJSON: () => geocodedCenter },
                        },
                      },
                    ]
                  : [],
              }),
          },
        },
      ],
    });
    TestBed.overrideTemplate(MapFieldComponent, '');
    fixture = TestBed.createComponent(MapFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput(
      'group',
      new FormGroup({ location: new FormControl(null) })
    );
    fixture.detectChanges();
  }

  function openMap() {
    component.openMap();
    // the search is subscribed through an effect on mapOpen
    TestBed.tick();
  }

  function search(center: google.maps.LatLngLiteral | undefined) {
    geocodedCenter = center;
    component.locationControl.setValue(suggestion('a place'));
    TestBed.tick();
  }

  beforeEach(() => {
    geocodedCenter = undefined;
  });

  describe('mapCenter', () => {
    it("falls back to GoogleMap's default center when nothing sets one", () => {
      create(baseConfig);
      openMap();
      expect(component.mapCenter()).toEqual(GOOGLE_MAP_DEFAULT_CENTER);
    });

    it("falls back to GoogleMap's default center when the options have no center", () => {
      create({ ...baseConfig, options: { zoom: 3 } });
      openMap();
      expect(component.mapCenter()).toEqual(GOOGLE_MAP_DEFAULT_CENTER);
    });

    it('uses options.center over the default', () => {
      create({ ...baseConfig, options: { center: optionsCenter } });
      openMap();
      expect(component.mapCenter()).toEqual(optionsCenter);
    });

    it('uses config.center over options.center', () => {
      create({
        ...baseConfig,
        center: configCenter,
        options: { center: optionsCenter },
      });
      openMap();
      expect(component.mapCenter()).toEqual(configCenter);
    });

    it('uses the searched place over config.center', () => {
      create({
        ...baseConfig,
        center: configCenter,
        options: { center: optionsCenter },
      });
      openMap();
      search(searchedCenter);
      expect(component.mapCenter()).toEqual(searchedCenter);
    });

    it('keeps the last defined center when a search finds no place, while the map is open', () => {
      create({ ...baseConfig, options: { center: optionsCenter } });
      openMap();
      search(searchedCenter);
      // the template reads the center on each change detection; a center never read was never bound to the map
      expect(component.mapCenter()).toEqual(searchedCenter);
      search(undefined);
      expect(component.mapCenter()).toEqual(searchedCenter);
    });

    it('falls back to config.center when a search finds no place and config.center is set', () => {
      create({ ...baseConfig, center: configCenter });
      openMap();
      search(searchedCenter);
      search(undefined);
      expect(component.mapCenter()).toEqual(configCenter);
    });

    it('forgets the searched place when the map is reopened', () => {
      create({ ...baseConfig, options: { center: optionsCenter } });
      openMap();
      search(searchedCenter);
      component.closeMap();
      TestBed.tick();
      openMap();
      expect(component.mapCenter()).toEqual(optionsCenter);
    });
  });

  describe('markers', () => {
    const positioned: TftMapMarker = {
      title: 'Placed',
      position: { lat: 4, lng: 4 },
      value: 1,
    };
    const unpositionedTitled: TftMapMarker = { title: 'Lost', value: 2 };
    const unpositionedUntitled: TftMapMarker = { value: 3 };

    let warn: jest.SpyInstance;

    beforeEach(() => {
      jest.useFakeTimers();
      warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
      warn.mockRestore();
      jest.useRealTimers();
    });

    /** Initializes the map and waits out the markers debounce */
    function loadMarkers() {
      component.onMapInit(stubMap);
      jest.advanceTimersByTime(500);
    }

    it('skips markers that have no position', () => {
      create({
        ...baseConfig,
        markers: () =>
          of([positioned, unpositionedTitled, unpositionedUntitled]),
      });
      loadMarkers();
      expect(component.currentMarkers()).toHaveLength(3);
      expect(component.positionedMarkers()).toEqual([
        { marker: positioned, position: positioned.position },
      ]);
    });

    it('warns in dev mode, naming the skipped markers by title, else index', () => {
      create({
        ...baseConfig,
        markers: () =>
          of([positioned, unpositionedTitled, unpositionedUntitled]),
      });
      loadMarkers();
      component.positionedMarkers();
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0][0]);
      expect(message).toContain('no position');
      expect(message).toContain('"Lost"');
      expect(message).toContain('at index 2');

      // re-reading or re-evaluating without a new emission does not warn again
      fixture.detectChanges();
      component.positionedMarkers();
      component.currentMarkers();
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('warns once per distinct set of skipped markers, while the positioned markers follow every emission', () => {
      const moved: TftMapMarker = {
        title: 'Moved',
        position: { lat: 5, lng: 5 },
        value: 4,
      };
      let loaded: TftMapMarker[] = [positioned, unpositionedTitled];
      create({ ...baseConfig, markers: () => of(loaded) });

      loadMarkers();
      expect(warn).toHaveBeenCalledTimes(1);

      // the map moved (idle re-runs markers) and the same marker is still skipped
      loaded = [moved, unpositionedTitled];
      loadMarkers();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(component.positionedMarkers()).toEqual([
        { marker: moved, position: moved.position },
      ]);

      // a different set is skipped
      loaded = [moved, unpositionedTitled, unpositionedUntitled];
      loadMarkers();
      expect(warn).toHaveBeenCalledTimes(2);
      expect(String(warn.mock.calls[1][0])).toContain('at index 2');
    });

    it('does not warn when every marker has a position', () => {
      create({ ...baseConfig, markers: () => of([positioned]) });
      loadMarkers();
      expect(component.positionedMarkers()).toHaveLength(1);
      expect(warn).not.toHaveBeenCalled();
    });
  });
});
