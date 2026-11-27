import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Animated, I18nManager, Platform, ScrollView, View} from 'react-native';
import {MenuButton} from './MenuButton.js';
import {styles} from './styles.js';

function toKey(id) {
  return String(id);
}

function ScrollingButtonMenuInner(props, ref) {
  const {
    items = [],
    onPress,
    selected,
    upperCase = false,
    selectedOpacity = 0.7,
    containerStyle,
    contentContainerStyle,
    scrollStyle,
    textStyle,
    activeTextStyle,
    buttonStyle,
    activeButtonStyle,
    firstButtonStyle,
    lastButtonStyle,
    activeColor,
    activeBackgroundColor: activeBackgroundColorProp,
    unstyled = false,
    autoCenter = true,
    gap = 10,
    scrollEnabled = true,
    showsHorizontalScrollIndicator = false,
    keyboardShouldPersistTaps = 'always',
    bounces = true,
    indicator = false,
    indicatorStyle,
    renderItem,
    testID,
    accessibilityLabel,
  } = props;

  const activeBackgroundColor =
    activeBackgroundColorProp !== undefined
      ? activeBackgroundColorProp
      : unstyled
        ? undefined
        : '#1e1e1e';

  const scrollRef = useRef(null);
  const layoutsRef = useRef(new Map());
  const viewportWidthRef = useRef(0);
  const contentWidthRef = useRef(0);
  const pendingScrollRef = useRef(null);
  const indicatorStart = useRef(new Animated.Value(0)).current;
  const indicatorWidth = useRef(new Animated.Value(0)).current;
  const [indicatorReady, setIndicatorReady] = useState(false);

  const selectedKey = selected != null ? toKey(selected) : null;

  const isRTL = I18nManager.isRTL;

  const centerOnId = useCallback((id, animated) => {
    const layout = layoutsRef.current.get(toKey(id));
    const viewportWidth = viewportWidthRef.current;
    const contentWidth = contentWidthRef.current;

    if (!layout || viewportWidth <= 0 || contentWidth <= 0) {
      return false;
    }

    const maxOffset = Math.max(0, contentWidth - viewportWidth);
    const centered = layout.x + (layout.width - viewportWidth) / 2;
    const offset = Math.min(maxOffset, Math.max(0, centered));
    // iOS accepts an offset from the leading edge in RTL. Android uses x.
    scrollRef.current?.scrollTo({
      x: isRTL && Platform.OS === 'ios' ? maxOffset - offset : offset,
      y: 0,
      animated,
    });
    return true;
  }, [isRTL]);

  const scrollToItem = useCallback((id, animated) => {
    pendingScrollRef.current = centerOnId(id, animated) ? null : {id, animated};
  }, [centerOnId]);

  const animateIndicator = useCallback(
    (id, animated = true) => {
      if (!indicator) {
        return;
      }

      const layout = layoutsRef.current.get(toKey(id));
      const contentWidth = contentWidthRef.current;
      if (!layout || contentWidth <= 0) {
        return;
      }

      const start = isRTL ? contentWidth - layout.x - layout.width : layout.x;
      setIndicatorReady(true);

      if (!animated) {
        indicatorStart.setValue(start);
        indicatorWidth.setValue(layout.width);
        return;
      }

      Animated.parallel([
        Animated.spring(indicatorStart, {
          toValue: start,
          useNativeDriver: false,
          bounciness: 0,
          speed: 20,
        }),
        Animated.spring(indicatorWidth, {
          toValue: layout.width,
          useNativeDriver: false,
          bounciness: 0,
          speed: 20,
        }),
      ]).start();
    },
    [indicator, indicatorStart, indicatorWidth, isRTL],
  );

  const syncSelectionUI = useCallback(
    (id, animated = true) => {
      if (autoCenter) {
        centerOnId(id, animated);
      }
      animateIndicator(id, animated);
    },
    [animateIndicator, autoCenter, centerOnId],
  );

  useEffect(() => {
    if (selected == null) {
      return;
    }
    syncSelectionUI(selected, true);
  }, [selected, syncSelectionUI]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToId: (id, animated = true) => scrollToItem(id, animated),
      scrollToIndex: (index, animated = true) => {
        const item = items[index];
        if (item) {
          scrollToItem(item.id, animated);
        }
      },
    }),
    [items, scrollToItem],
  );

  const syncLayout = useCallback(() => {
    const pending = pendingScrollRef.current;
    if (pending != null && centerOnId(pending.id, pending.animated)) {
      pendingScrollRef.current = null;
      if (selected != null) {
        animateIndicator(selected, false);
      }
      return;
    }
    if (selected != null) {
      syncSelectionUI(selected, false);
    }
  }, [animateIndicator, centerOnId, selected, syncSelectionUI]);

  const handleViewportLayout = useCallback(event => {
    const {width} = event.nativeEvent.layout;
    if (viewportWidthRef.current !== width) {
      viewportWidthRef.current = width;
      syncLayout();
    }
  }, [syncLayout]);

  const handleContentSizeChange = useCallback(width => {
    if (contentWidthRef.current !== width) {
      contentWidthRef.current = width;
      syncLayout();
    }
  }, [syncLayout]);

  const handleItemLayout = useCallback((id, event) => {
    const {x, width} = event.nativeEvent.layout;
    const key = toKey(id);
    const previous = layoutsRef.current.get(key);
    if (previous?.x === x && previous.width === width) {
      return;
    }
    layoutsRef.current.set(key, {x, width});

    const pending = pendingScrollRef.current;
    if (key === selectedKey || (pending && toKey(pending.id) === key)) {
      syncLayout();
    }
  }, [selectedKey, syncLayout]);

  const handlePress = useCallback(
    (item) => {
      if (typeof item.onPress === 'function') {
        item.onPress(item);
      } else if (typeof onPress === 'function') {
        onPress(item);
      }

      syncSelectionUI(item.id, true);
    },
    [onPress, syncSelectionUI],
  );

  const lastIndex = items.length - 1;

  const indicatorNode = useMemo(() => {
    if (!indicator || !indicatorReady) {
      return null;
    }

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.indicator,
          indicatorStyle,
          {
            start: indicatorStart,
            width: indicatorWidth,
          },
        ]}
      />
    );
  }, [
    indicator,
    indicatorStart,
    indicatorReady,
    indicatorStyle,
    indicatorWidth,
  ]);

  return (
    <View
      style={[styles.container, containerStyle]}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        scrollEnabled={scrollEnabled}
        showsHorizontalScrollIndicator={showsHorizontalScrollIndicator}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        bounces={bounces}
        style={[styles.scroll, scrollStyle]}
        contentContainerStyle={[styles.content, contentContainerStyle]}
        onLayout={handleViewportLayout}
        onContentSizeChange={handleContentSizeChange}
      >
        {items.map((item, index) => (
          <MenuButton
            key={toKey(item.id)}
            item={item}
            index={index}
            isFirst={index === 0}
            isLast={index === lastIndex}
            selected={selectedKey === toKey(item.id)}
            upperCase={upperCase}
            selectedOpacity={selectedOpacity}
            unstyled={unstyled}
            gap={gap}
            textStyle={textStyle}
            activeTextStyle={activeTextStyle}
            buttonStyle={buttonStyle}
            activeButtonStyle={activeButtonStyle}
            firstButtonStyle={firstButtonStyle}
            lastButtonStyle={lastButtonStyle}
            activeColor={activeColor}
            activeBackgroundColor={activeBackgroundColor}
            renderItem={renderItem}
            onPress={handlePress}
            onLayout={handleItemLayout}
          />
        ))}
        {indicatorNode}
      </ScrollView>
    </View>
  );
}

const ScrollingButtonMenu = forwardRef(ScrollingButtonMenuInner);
ScrollingButtonMenu.displayName = 'ScrollingButtonMenu';

export {ScrollingButtonMenu};
export default ScrollingButtonMenu;
