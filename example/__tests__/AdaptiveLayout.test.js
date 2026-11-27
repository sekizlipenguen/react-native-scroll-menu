import React from 'react';
import {Animated, I18nManager, Platform, ScrollView} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {
  ScrollingButtonMenu,
  ScrollingTabScenes,
} from '@sekizlipenguen/react-native-scroll-menu';

const items = [
  {id: 'first', name: 'First', testID: 'first'},
  {id: 'middle', name: 'Middle', testID: 'middle'},
  {id: 'last', name: 'Last', testID: 'last'},
];

const layout = (width, x = 0, height = 100) => ({
  nativeEvent: {layout: {width, height, x, y: 0}},
});

let tree;
let rtl;
let os;
let scrollTo;

beforeEach(() => {
  rtl = I18nManager.isRTL;
  os = Platform.OS;
  scrollTo = jest
    .spyOn(ScrollView.prototype, 'scrollTo')
    .mockImplementation(() => {});
  scrollTo.mockClear();
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  I18nManager.isRTL = rtl;
  Platform.OS = os;
  jest.restoreAllMocks();
});

const pager = () => tree.root.findByType(Animated.ScrollView).props;
const menu = () => tree.root.findAllByType(ScrollView)[0].props;

function resizePager(width, contentWidth = width * items.length) {
  act(() => pager().onLayout(layout(width)));
  act(() => pager().onContentSizeChange(contentWidth, 140));
}

function finishSwipe(x, width) {
  act(() =>
    pager().onMomentumScrollEnd({
      nativeEvent: {contentOffset: {x}, layoutMeasurement: {width}},
    }),
  );
}

it('fits and realigns the selected page to the measured inner viewport without animating or emitting a change', () => {
  const onChange = jest.fn();
  const props = {
    items,
    selected: 'middle',
    onChange,
    height: 140,
    style: {paddingLeft: 61, paddingRight: 13},
    sceneContainerStyle: {marginHorizontal: 6},
  };
  act(() => {
    tree = renderer.create(<ScrollingTabScenes {...props} />);
  });
  expect(scrollTo.mock.calls.length).toBe(0);

  resizePager(244.5);
  expect(scrollTo.mock.calls).toEqual([[{x: 244.5, y: 0, animated: false}]]);
  expect(
    tree.root
      .findAllByType(Animated.View)
      .filter(node =>
        node.props.style?.some?.(entry => entry?.width === 244.5),
      ),
  ).toHaveLength(3);

  scrollTo.mockClear();
  act(() => pager().onScrollBeginDrag());
  act(() => pager().onLayout(layout(412.25)));
  expect(scrollTo.mock.calls.length).toBe(0);
  act(() => pager().onContentSizeChange(1236.75, 140));
  expect(scrollTo.mock.calls).toEqual([[{x: 412.25, y: 0, animated: false}]]);
  finishSwipe(489, 244.5);
  expect(scrollTo).toHaveBeenLastCalledWith({x: 412.25, y: 0, animated: false});

  resizePager(412.75);
  expect(scrollTo).toHaveBeenLastCalledWith({x: 412.75, y: 0, animated: false});
  expect(onChange).not.toHaveBeenCalled();

  act(() => tree.update(<ScrollingTabScenes {...props} selected="last" />));
  expect(scrollTo).toHaveBeenLastCalledWith({x: 825.5, y: 0, animated: true});
  expect(onChange).not.toHaveBeenCalled();
});

it.each([
  ['ios', false, 0, 480],
  ['android', false, 0, 480],
  ['ios', true, 0, 480],
  ['android', true, 480, 0],
])(
  'maps imperative navigation and swipes on %s (RTL: %s)',
  (platform, isRTL, first, last) => {
    I18nManager.isRTL = isRTL;
    Platform.OS = platform;
    const ref = React.createRef();
    const onChange = jest.fn();
    act(() => {
      tree = renderer.create(
        <ScrollingTabScenes
          ref={ref}
          items={items}
          height={140}
          onChange={onChange}
        />,
      );
    });
    resizePager(240);
    expect(scrollTo).toHaveBeenLastCalledWith({
      x: first,
      y: 0,
      animated: false,
    });
    scrollTo.mockClear();
    act(() => ref.current.goToId('last', false));
    expect(scrollTo.mock.calls).toEqual([[{x: last, y: 0, animated: false}]]);
    expect(onChange.mock.calls).toEqual([[items[2], 2]]);

    finishSwipe(first, 240);
    expect(onChange).toHaveBeenCalledTimes(1);
    act(() => pager().onScrollBeginDrag());
    finishSwipe(first, 240);
    expect(onChange.mock.calls).toEqual([
      [items[2], 2],
      [items[0], 0],
    ]);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  },
);

it.each([
  ['ios', false, 220, 40],
  ['android', true, 0, 0],
  ['ios', true, 220, 40],
])(
  'clamps and recenters the menu on %s (RTL: %s)',
  (platform, isRTL, initial, resized) => {
    I18nManager.isRTL = isRTL;
    Platform.OS = platform;
    act(() => {
      tree = renderer.create(
        <ScrollingButtonMenu items={items} selected="last" indicator />,
      );
    });
    act(() => menu().onLayout(layout(140)));
    act(() =>
      tree.root
        .findByProps({testID: 'last', accessibilityRole: 'tab'})
        .props.onLayout(layout(60, isRTL ? 12 : 288)),
    );
    expect(scrollTo.mock.calls.length).toBe(0);
    act(() => menu().onContentSizeChange(360, 40));
    expect(scrollTo).toHaveBeenLastCalledWith({
      x: initial,
      y: 0,
      animated: false,
    });
    const indicator = tree.root.findByType(Animated.View).props.style[2];
    expect(indicator.start.__getValue()).toBe(288);
    expect(indicator.width.__getValue()).toBe(60);

    act(() => menu().onLayout(layout(320)));
    expect(scrollTo).toHaveBeenLastCalledWith({
      x: resized,
      y: 0,
      animated: false,
    });
    scrollTo.mockClear();
    act(() => menu().onLayout(layout(320, 0, 90)));
    expect(scrollTo.mock.calls.length).toBe(0);
  },
);

it('honors a queued ref call with autoCenter disabled and keeps the selected indicator', () => {
  const ref = React.createRef();
  act(() => {
    tree = renderer.create(
      <ScrollingButtonMenu
        ref={ref}
        items={items}
        selected="first"
        autoCenter={false}
        indicator
      />,
    );
  });
  act(() => ref.current.scrollToId('last'));
  act(() => menu().onLayout(layout(100)));
  act(() => menu().onContentSizeChange(300, 40));
  act(() =>
    tree.root
      .findByProps({testID: 'first', accessibilityRole: 'tab'})
      .props.onLayout(layout(50, 10)),
  );
  expect(scrollTo.mock.calls.length).toBe(0);
  act(() =>
    tree.root
      .findByProps({testID: 'last', accessibilityRole: 'tab'})
      .props.onLayout(layout(50, 240)),
  );
  expect(scrollTo.mock.calls).toEqual([[{x: 200, y: 0, animated: true}]]);
  expect(
    tree.root.findByType(Animated.View).props.style[2].start.__getValue(),
  ).toBe(10);

  act(() => ref.current.scrollToIndex(0, false));
  expect(scrollTo).toHaveBeenLastCalledWith({x: 0, y: 0, animated: false});
  act(() => menu().onContentSizeChange(350, 40));
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it('handles a controlled tab press with one pager command and one change', () => {
  const onChange = jest.fn();
  const onPress = jest.fn();
  function ControlledTabs() {
    const [selected, setSelected] = React.useState('first');
    return (
      <ScrollingTabScenes
        items={items}
        selected={selected}
        height={140}
        autoCenter={false}
        onPress={onPress}
        onChange={(item, index) => {
          onChange(item, index);
          setSelected(item.id);
        }}
      />
    );
  }

  act(() => {
    tree = renderer.create(<ControlledTabs />);
  });
  resizePager(240);
  scrollTo.mockClear();
  act(() =>
    tree.root
      .findByProps({testID: 'last', accessibilityRole: 'tab'})
      .props.onPress(),
  );
  expect(scrollTo.mock.calls).toEqual([[{x: 480, y: 0, animated: true}]]);
  expect(onChange.mock.calls).toEqual([[items[2], 2]]);
  expect(onPress.mock.calls).toEqual([[items[2]]]);
});

it('recalculates the selected scroll offset when only content width changes', () => {
  act(() => {
    tree = renderer.create(
      <ScrollingButtonMenu items={items} selected="last" />,
    );
  });
  act(() => menu().onLayout(layout(200)));
  act(() => menu().onContentSizeChange(340, 40));
  act(() =>
    tree.root
      .findByProps({testID: 'last', accessibilityRole: 'tab'})
      .props.onLayout(layout(44, 280)),
  );
  expect(scrollTo).toHaveBeenLastCalledWith({x: 140, y: 0, animated: false});
  act(() => menu().onContentSizeChange(390, 40));
  expect(scrollTo).toHaveBeenLastCalledWith({x: 190, y: 0, animated: false});
  act(() => menu().onContentSizeChange(400, 40));
  expect(scrollTo).toHaveBeenLastCalledWith({x: 200, y: 0, animated: false});
});
