"use client";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTabList, useTab, useTabPanel } from "react-aria/useTabList";
import { useFocusRing } from "react-aria/useFocusRing";
import { mergeProps } from "react-aria/mergeProps";
import { useTabListState, type TabListState } from "react-stately/useTabListState";
import { Item } from "react-stately/Item";

import styles from "./tabs.module.css";

type TabItem = { id: string; label: string; content: ReactNode };

function revealTab(container: HTMLDivElement, tab: HTMLElement) {
  const left = tab.offsetLeft;
  if (left < container.scrollLeft) container.scrollLeft = left;
  else if (left + tab.offsetWidth > container.scrollLeft + container.clientWidth)
    container.scrollLeft = left + tab.offsetWidth - container.clientWidth;
}

/** Explicit React Aria selection contract; local composition of Untitled UI Underline tabs. */
export function UntitledTabs({
  items,
  selectedKey,
  onSelectionChange,
  label,
  keepMounted = false,
  disabled = false,
}: {
  items: TabItem[];
  selectedKey: string;
  onSelectionChange: (key: string) => void;
  label: string;
  keepMounted?: boolean;
  disabled?: boolean;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const instanceId = useId();
  const state = useTabListState<TabItem>({
    items,
    selectedKey,
    onSelectionChange: (key) => onSelectionChange(String(key)),
    isDisabled: disabled,
    children: (item) => (
      <Item key={item.id} textValue={item.label}>
        {item.label}
      </Item>
    ),
  });
  const { tabListProps } = useTabList({ "aria-label": label, isDisabled: disabled }, state, list);
  useEffect(() => {
    const root = strip.current;
    const outer = rail.current;
    const tabs = list.current;
    if (!root || !outer || !tabs) return;
    const labels = Array.from(tabs.querySelectorAll<HTMLElement>("[data-tab-text]"));
    const revealSelected = () => {
      if (!outer.clientWidth || !labels.length) return;
      // Measure labels independently of any current picker. When scrolling
      // is needed, show a whole number of tabs, including at larger font sizes.
      const listStyle = getComputedStyle(tabs);
      const gap = parseFloat(listStyle.columnGap) || 0;
      const inset =
        parseFloat(listStyle.paddingInlineStart) + parseFloat(listStyle.paddingInlineEnd);
      const available = outer.clientWidth - inset;
      const widths = labels.map((label) => {
        const style = getComputedStyle(label.parentElement!);
        return Math.max(
          parseFloat(style.minWidth) || 0,
          label.getBoundingClientRect().width +
            parseFloat(style.paddingInlineStart) +
            parseFloat(style.paddingInlineEnd),
        );
      });
      const total = widths.reduce((sum, width) => sum + width, 0) + (widths.length - 1) * gap;
      if (listStyle.display === "none") return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const mobile = getComputedStyle(outer).display === "flex";
      const room = available - 3.25 * rem; // Picker width and gap
      setSlots(
        mobile && total > available + 0.5
          ? Math.max(1, Math.floor((room + gap) / (Math.max(...widths) + gap)))
          : 0,
      );
      const active = root.querySelector<HTMLElement>('[aria-selected="true"]');
      if (active) revealTab(root, active);
    };
    revealSelected();
    const observer = new ResizeObserver(revealSelected);
    observer.observe(root);
    observer.observe(outer);
    labels.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [selectedKey, items, slots]);
  return (
    <div className={styles.root}>
      <div
        ref={rail}
        className={styles.rail}
        data-count={items.length}
        data-slots={slots || undefined}
        style={slots ? ({ "--tab-slots": slots } as CSSProperties) : undefined}
      >
        <div
          className={styles.strip}
          ref={strip}
          onFocusCapture={(event) => {
            const tab = (event.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
            if (tab) revealTab(event.currentTarget, tab);
          }}
          role="region"
          aria-label={`${label} tabs`}
          tabIndex={0}
        >
          <div {...tabListProps} ref={list} className={styles.list}>
            {items.map((item) => (
              <UnderlineTab key={item.id} item={item} state={state} instanceId={instanceId} />
            ))}
          </div>
        </div>
        {slots > 0 ? (
          <div className={styles.picker}>
            <ChevronDown className="size-5" aria-hidden />
            <select
              aria-label={`Choose from ${label}`}
              disabled={disabled}
              value={selectedKey}
              onChange={(event) => onSelectionChange(event.currentTarget.value)}
            >
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>
      {items.map((item) => (
        <UnderlinePanel
          key={item.id}
          item={item}
          state={state}
          instanceId={instanceId}
          keepMounted={keepMounted}
        />
      ))}
    </div>
  );
}

function UnderlineTab({
  item,
  state,
  instanceId,
}: {
  item: TabItem;
  state: TabListState<TabItem>;
  instanceId: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { tabProps, isSelected, isDisabled } = useTab({ key: item.id }, state, ref);
  const { focusProps, isFocusVisible } = useFocusRing();
  return (
    <div
      {...mergeProps(tabProps, focusProps)}
      ref={ref}
      id={`${instanceId}-tab-${item.id}`}
      aria-controls={`${instanceId}-panel-${item.id}`}
      className={styles.tab}
      data-selected={isSelected || undefined}
      data-disabled={isDisabled || undefined}
      data-focus-visible={isFocusVisible || undefined}
    >
      <span data-tab-text>{item.label}</span>
    </div>
  );
}

function UnderlinePanel({
  item,
  state,
  instanceId,
  keepMounted,
}: {
  item: TabItem;
  state: TabListState<TabItem>;
  instanceId: string;
  keepMounted: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { tabPanelProps } = useTabPanel({ id: item.id }, state, ref);
  const { focusProps, isFocusVisible } = useFocusRing();
  const selected = state.selectedKey === item.id;
  if (!selected && !keepMounted) return null;
  return (
    <div
      {...mergeProps(tabPanelProps, focusProps)}
      ref={ref}
      id={`${instanceId}-panel-${item.id}`}
      aria-labelledby={`${instanceId}-tab-${item.id}`}
      className={styles.panel}
      hidden={!selected}
      inert={!selected}
      data-inert={!selected || undefined}
      data-focus-visible={isFocusVisible || undefined}
    >
      {item.content}
    </div>
  );
}
