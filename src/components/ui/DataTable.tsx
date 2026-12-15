'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight, ChevronDown, Check, Info, ArrowUp, ArrowDown, ArrowUpDown, X, CalendarCheck, GripVertical } from 'lucide-react';
import { Button } from './Button';
import { UserActivityReportModal } from './UserActivityReportModal';

export interface Column<T> {
  header: React.ReactNode;
  accessor: keyof T | ((item: T) => React.ReactNode);
  className?: string;
  sortable?: boolean;
  sortValue?: (item: T) => string | number | Date | null | undefined;
}

export interface SortInfo<T> {
  columnIndex: number | null;
  column: Column<T> | null;
  direction: 'asc' | 'desc';
  headerLabel: string;
}

export interface HeaderGroupItem {
  header: React.ReactNode;
  colSpan?: number;
  className?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  headerGroups?: HeaderGroupItem[];
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  onSearch?: (term: string) => void;
  isLoading?: boolean;
  headerAction?: React.ReactNode;
  rightAction?: React.ReactNode;
  pageSize?: number;
  pageSizeOptions?: number[];
  minHeight?: string;
  emptyMessage?: string;
  defaultSortIndex?: number | null;
  defaultSortDirection?: 'asc' | 'desc';
  onPrint?: (sortedData: T[], sortInfo: SortInfo<T>) => void;
  hideTablePrint?: boolean;
  pinRowTop?: (item: T) => boolean;
  rowClassName?: (item: T) => string | undefined;
  onRowClick?: (item: T) => void;
  printTriggerRef?: React.MutableRefObject<(() => void) | null>;
  onSortedChange?: (sortedData: T[], sortInfo: SortInfo<T>) => void;
  userReportTriggerRef?: React.MutableRefObject<(() => void) | null>;
  enableUserReport?: boolean;
  hidePageSizeSelector?: boolean;
  hidePageSizeDropdown?: boolean;
  onReorder?: (reorderedItems: T[]) => void;
}

function extractTextFromReactNode(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    return node.map(extractTextFromReactNode).join(' ');
  }
  if (React.isValidElement(node)) {
    const props = node.props as any;
    if (props) {
      if (props['data-sort-value'] !== undefined) {
        return String(props['data-sort-value']);
      }
      if (props.children) {
        const text = extractTextFromReactNode(props.children);
        if (text.trim()) return text;
      }
      if (typeof props.title === 'string' && props.title.trim()) {
        const t = props.title.trim().toLowerCase();
        if (!t.startsWith('click') && !t.startsWith('hover')) {
          return props.title;
        }
      }
    }
  }
  return '';
}

function naturalCompare(a: any, b: any): number {
  if (a === b) return 0;
  if (a === null || a === undefined || a === '') return 1;
  if (b === null || b === undefined || b === '') return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }

  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime();
  }

  const strA = String(a).trim();
  const strB = String(b).trim();

  // If numbers embedded in strings (e.g. ₹ 5,000, 100 kg, 20%)
  const cleanA = strA.replace(/^[₹$€£\s]+/, '').replace(/,/g, '').replace(/%$/, '');
  const cleanB = strB.replace(/^[₹$€£\s]+/, '').replace(/,/g, '').replace(/%$/, '');
  const numA = Number(cleanA);
  const numB = Number(cleanB);
  if (!isNaN(numA) && !isNaN(numB) && cleanA !== '' && cleanB !== '') {
    return numA - numB;
  }

  // If date strings (e.g. 28-09-2026, 2026-10-06, 05/10/2026)
  const dmyMatchA = strA.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  const dmyMatchB = strB.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatchA && dmyMatchB) {
    const timeA = new Date(`${dmyMatchA[3]}-${dmyMatchA[2].padStart(2, '0')}-${dmyMatchA[1].padStart(2, '0')}T00:00:00`).getTime();
    const timeB = new Date(`${dmyMatchB[3]}-${dmyMatchB[2].padStart(2, '0')}-${dmyMatchB[1].padStart(2, '0')}T00:00:00`).getTime();
    if (!isNaN(timeA) && !isNaN(timeB)) {
      return timeA - timeB;
    }
  }

  const dateA = Date.parse(strA);
  const dateB = Date.parse(strB);
  if (!isNaN(dateA) && !isNaN(dateB) && (strA.includes('-') || strA.includes('/')) && strA.length >= 8 && strB.length >= 8) {
    return dateA - dateB;
  }

  return strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
}

function getColumnValue<T>(item: T, col: Column<T>): any {
  if (col.sortValue) {
    return col.sortValue(item);
  }

  if (typeof col.accessor === 'string' || typeof col.accessor === 'number') {
    return (item as any)[col.accessor];
  }

  if (typeof col.accessor === 'function') {
    try {
      const rendered = col.accessor(item);
      if (typeof rendered === 'string' || typeof rendered === 'number' || typeof rendered === 'boolean') {
        return rendered;
      }
      return extractTextFromReactNode(rendered);
    } catch {
      return '';
    }
  }

  return '';
}

const DATE_COLUMN_REGEX = /date|created|updated|dispatch|expected|shipment|registered|timestamp|delivery|recorded|setup|onboarded|valid[_\s-]?until|validity|expires?|expiry|follow[_\s-]?up\s*(date|time|at)|captured|capture\s+log/i;

function isDateColumn<T>(col: Column<T>): boolean {
  let headerText = '';
  if (typeof col.header === 'string') {
    headerText = col.header;
  } else if (col.header) {
    headerText = extractTextFromReactNode(col.header);
  }
  if (DATE_COLUMN_REGEX.test(headerText)) return true;
  if (typeof col.accessor === 'string' && DATE_COLUMN_REGEX.test(col.accessor)) return true;
  if (col.className && /(^|\s)(date-col|col-date)(\s|$)/i.test(col.className)) return true;
  return false;
}

// Identifier columns (CUST. ID, Quote No, SO No., Invoice No., Art No., Item Code, ...) are centred
// like date/status columns. Header must END with the id word, so counts like "No. Of Packages" stay as they are.
const ID_COLUMN_REGEX = /(^|[\s.])(id|no\.?|number|code|#)\s*$/i;

function isIdColumn<T>(col: Column<T>): boolean {
  const headerText = typeof col.header === 'string' ? col.header : (col.header ? extractTextFromReactNode(col.header) : '');
  if (ID_COLUMN_REGEX.test(headerText.trim())) return true;
  if (col.className && /(^|\s)(id-col|col-id)(\s|$)/i.test(col.className)) return true;
  return false;
}

const STATUS_COLUMN_REGEX = /status|stage|state|packed|shipped|invoiced|approval/i;

function isStatusColumn<T>(col: Column<T>): boolean {
  let headerText = '';
  if (typeof col.header === 'string') {
    headerText = col.header;
  } else if (col.header) {
    headerText = extractTextFromReactNode(col.header);
  }
  if (STATUS_COLUMN_REGEX.test(headerText)) return true;
  if (typeof col.accessor === 'string' && STATUS_COLUMN_REGEX.test(col.accessor)) return true;
  if (col.className && /(^|\s)(status-col|col-status)(\s|$)/i.test(col.className)) return true;
  return false;
}

export function DataTable<T extends { id: string | number }>({ 
  columns, 
  data, 
  headerGroups,
  title, 
  subtitle, 
  searchPlaceholder = "Search...", 
  onSearch,
  isLoading,
  headerAction,
  rightAction,
  pageSize = 10,
  pageSizeOptions = [10, 20, 30, 50],
  minHeight = 'h-[calc(100vh-13.5rem)] md:h-[calc(100vh-11.25rem)] min-h-[380px]',
  emptyMessage,
  defaultSortIndex = null,
  defaultSortDirection = 'asc',
  onPrint,
  hideTablePrint = false,
  pinRowTop,
  rowClassName,
  onRowClick,
  printTriggerRef,
  onSortedChange,
  userReportTriggerRef,
  enableUserReport = true,
  hidePageSizeSelector = false,
  hidePageSizeDropdown = true,
  onReorder,
}: DataTableProps<T>) {
  const [draggedId, setDraggedId] = useState<string | number | null>(null);
  const [dragOverId, setDragOverId] = useState<string | number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [currentPageSize, setCurrentPageSize] = useState<number>(pageSize);
  const [isPageSizeOpen, setIsPageSizeOpen] = useState(false);
  const pageSizeDropdownRef = useRef<HTMLDivElement>(null);
  const [sortColumnIndex, setSortColumnIndex] = useState<number | null>(defaultSortIndex ?? null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(defaultSortDirection || 'asc');
  
  // Synchronize when pageSize prop changes from parent
  useEffect(() => {
    if (pageSize) {
      setCurrentPageSize(pageSize);
    }
  }, [pageSize]);

  // Click outside to close page size dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pageSizeDropdownRef.current && !pageSizeDropdownRef.current.contains(event.target as Node)) {
        setIsPageSizeOpen(false);
      }
    };
    if (isPageSizeOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPageSizeOpen]);

  // Ensure active page size is included in options
  const resolvedPageSizeOptions = useMemo(() => {
    const set = new Set([...pageSizeOptions, currentPageSize]);
    return Array.from(set).sort((a, b) => a - b);
  }, [pageSizeOptions, currentPageSize]);
  
  // User Activity & Updates Report state
  const [isUserReportOpen, setIsUserReportOpen] = useState(false);
  const [appliedUserFilter, setAppliedUserFilter] = useState<{ items: T[]; summary: string } | null>(null);

  // Bind external user report trigger ref if passed from parent PageActionsMenu
  useEffect(() => {
    if (userReportTriggerRef) {
      userReportTriggerRef.current = () => {
        setIsUserReportOpen(true);
      };
    }
  }, [userReportTriggerRef]);

  // Auto-focus search input when popup opens
  useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  // Click outside and escape key handling to close popup
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };

    if (isSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen]);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
    if (onSearch) onSearch(e.target.value);
  };

  const handleSort = (index: number) => {
    const col = columns[index];
    const isAction = typeof col.header === 'string' && (col.header.toLowerCase() === 'actions' || col.header.toLowerCase() === 'action');
    if (col.sortable === false || isAction) return;

    if (sortColumnIndex === index) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumnIndex(index);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const sourceData = React.useMemo(() => {
    return appliedUserFilter ? appliedUserFilter.items : data;
  }, [appliedUserFilter, data]);

  const filteredData = React.useMemo(() => {
    if (!searchTerm.trim()) return sourceData;
    
    const lowerSearch = searchTerm.toLowerCase().trim();
    const searchWords = lowerSearch.split(/\s+/).filter(Boolean);
    
    // Deep flattener to extract all string values from an object/array
    const getAllValues = (obj: any): string[] => {
      let values: string[] = [];
      if (obj === null || obj === undefined) return values;
      
      if (typeof obj === 'string' || typeof obj === 'number') {
        values.push(obj.toString().toLowerCase());
      } else if (Array.isArray(obj)) {
        obj.forEach(item => {
          values = values.concat(getAllValues(item));
        });
      } else if (typeof obj === 'object') {
        Object.values(obj).forEach(val => {
          values = values.concat(getAllValues(val));
        });
      }
      return values;
    };

    return sourceData.filter(item => {
      const itemValues = getAllValues(item);

      return searchWords.every(word => 
        itemValues.some(val => val.includes(word))
      );
    });
  }, [sourceData, searchTerm]);

  const sortedData = React.useMemo(() => {
    let list = filteredData;
    if (sortColumnIndex !== null && sortColumnIndex >= 0 && sortColumnIndex < columns.length) {
      const activeCol = columns[sortColumnIndex];
      const modifier = sortDirection === 'asc' ? 1 : -1;
      list = [...filteredData].sort((a, b) => {
        const valA = getColumnValue(a, activeCol);
        const valB = getColumnValue(b, activeCol);
        return modifier * naturalCompare(valA, valB);
      });
    }

    if (pinRowTop) {
      const pinned: T[] = [];
      const regular: T[] = [];
      list.forEach(item => {
        if (pinRowTop(item)) {
          pinned.push(item);
        } else {
          regular.push(item);
        }
      });
      return [...pinned, ...regular];
    }

    return list;
  }, [filteredData, sortColumnIndex, sortDirection, columns, pinRowTop]);

  const currentSortInfo: SortInfo<T> = React.useMemo(() => {
    const col = sortColumnIndex !== null && sortColumnIndex >= 0 && sortColumnIndex < columns.length ? columns[sortColumnIndex] : null;
    let label = 'Default';
    if (col) {
      if (typeof col.header === 'string') {
        label = col.header;
      } else {
        label = extractTextFromReactNode(col.header) || 'Selected Column';
      }
    }
    return {
      columnIndex: sortColumnIndex,
      column: col,
      direction: sortDirection,
      headerLabel: label,
    };
  }, [sortColumnIndex, sortDirection, columns]);

  // Synchronize print trigger ref with latest sorted data and sorting metadata
  React.useEffect(() => {
    if (printTriggerRef) {
      printTriggerRef.current = () => {
        if (onPrint) {
          onPrint(sortedData, currentSortInfo);
        }
      };
    }
  }, [printTriggerRef, onPrint, sortedData, currentSortInfo]);

  // Optionally notify parent component of sorted data and sort metadata changes
  React.useEffect(() => {
    if (onSortedChange) {
      onSortedChange(sortedData, currentSortInfo);
    }
  }, [onSortedChange, sortedData, currentSortInfo]);

  const totalPages = Math.ceil(sortedData.length / currentPageSize);
  const paginatedData = React.useMemo(() => {
    const start = (currentPage - 1) * currentPageSize;
    return sortedData.slice(start, start + currentPageSize);
  }, [sortedData, currentPage, currentPageSize]);

  return (
    <div className={`bg-white rounded-2xl md:rounded-3xl border border-zinc-200 overflow-hidden shadow-sm transition-all duration-300 flex flex-col ${minHeight}`}>
      {/* Table Header Section - Unified One-Line Toolbar */}
      {(title || subtitle || searchPlaceholder || headerAction || rightAction || (onPrint && !hideTablePrint)) && (
        <div className="px-4 py-2.5 md:px-6 md:py-3 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2.5 bg-zinc-50/70 min-w-0 shrink-0">
          {/* Left: Title & Subtitle Info (if provided) + All Filters aligned to left side */}
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 flex-1">
            {(title || subtitle) && (
              <div className="flex items-center gap-2.5 shrink-0 mr-1">
                {title && <h3 className="text-lg md:text-xl font-black tracking-tight text-zinc-900">{title}</h3>}
                {subtitle && (
                  <div className="relative group/info inline-flex items-center">
                    <button
                      type="button"
                      tabIndex={0}
                      aria-label="Table description info"
                      className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#9E1B1D] bg-[#FFF1F1] hover:bg-[#FFE4E4] transition-all cursor-help focus:outline-none focus:ring-2 focus:ring-[#C82A2B]/40 shrink-0"
                    >
                      <Info size={12} strokeWidth={2.5} />
                    </button>
                    <div className="pointer-events-none group-hover/info:pointer-events-auto absolute left-0 top-full mt-2 z-50 w-72 max-w-[calc(100vw-3rem)] p-3 bg-zinc-900 text-white rounded-xl shadow-xl border border-zinc-750 opacity-0 invisible group-hover/info:opacity-100 group-hover/info:visible group-focus-within/info:opacity-100 group-focus-within/info:visible transition-all duration-200 transform scale-95 group-hover/info:scale-100 group-focus-within/info:scale-100 origin-top-left before:absolute before:-top-2 before:left-0 before:right-0 before:h-2">
                      <div className="absolute -top-1 left-2 w-2 h-2 bg-zinc-900 border-t border-l border-zinc-700 rotate-45" />
                      <p className="relative z-10 text-xs font-medium leading-relaxed text-zinc-200 normal-case tracking-normal">
                        {subtitle}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Filters aligned strictly to left side */}
            {headerAction && (
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                {headerAction}
              </div>
            )}
          </div>

          {/* Right: Search only on the right side */}
          <div className="flex items-center gap-2 shrink-0 ml-auto justify-end">
            {/* Search (Lens) Icon & Popup */}
            {searchPlaceholder && (
              <div className="relative shrink-0" ref={searchContainerRef}>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(prev => !prev)}
                  className={`h-10 ${searchTerm.trim() ? 'px-3' : 'w-10 px-0 justify-center'} bg-white border border-zinc-200 hover:border-[#C82A2B]/60 rounded-xl text-xs font-bold text-zinc-700 transition-all flex items-center gap-2 cursor-pointer shadow-2xs ${
                    searchTerm.trim()
                      ? '!bg-[#C82A2B] !text-white !border-[#C82A2B] shadow-md shadow-[#C82A2B]/25 ring-2 ring-[#C82A2B]/30'
                      : isSearchOpen
                        ? 'bg-[#FFF1F1] text-[#9E1B1D] border-[#C82A2B] ring-2 ring-[#C82A2B]/20'
                        : 'hover:bg-zinc-50'
                  }`}
                  title={searchTerm.trim() ? `Filtered by "${searchTerm}" (Click to edit)` : (typeof searchPlaceholder === 'string' && searchPlaceholder ? searchPlaceholder : "Search table")}
                  aria-label="Search"
                >
                  <Search size={15} className={searchTerm.trim() ? 'text-white' : 'text-[#9E1B1D]'} />
                  {searchTerm.trim() ? (
                    <span className="flex items-center gap-1.5 max-w-[120px]">
                      <span className="truncate text-xs font-bold">{searchTerm}</span>
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSearchTerm('');
                          setCurrentPage(1);
                          if (onSearch) onSearch('');
                        }}
                        className="p-0.5 rounded-full hover:bg-black/20 text-white/80 hover:text-white transition-colors cursor-pointer"
                        title="Clear search"
                      >
                        <X size={12} strokeWidth={2.5} />
                      </span>
                    </span>
                  ) : null}
                </button>

                {/* Search Popup Dropdown */}
                {isSearchOpen && (
                  <div className="absolute right-0 top-full mt-2 z-50 w-72 sm:w-80 p-3 bg-white rounded-2xl shadow-2xl border border-zinc-200 animate-in fade-in zoom-in-95 duration-150 ring-4 ring-[#C82A2B]/10">
                    <div className="relative flex items-center">
                      <Search className="absolute left-3 text-[#9E1B1D]" size={15} />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchTerm}
                        onChange={handleSearchChange}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape' || e.key === 'Enter') {
                            setIsSearchOpen(false);
                          }
                        }}
                        placeholder={searchPlaceholder}
                        className="h-10 bg-zinc-50 border border-zinc-200 focus:border-[#C82A2B] rounded-xl py-2 pl-9 pr-14 text-xs font-bold outline-none focus:ring-2 focus:ring-[#C82A2B]/20 w-full transition-all text-zinc-900 placeholder:text-zinc-400"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        {searchTerm && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchTerm('');
                              setCurrentPage(1);
                              if (onSearch) onSearch('');
                              searchInputRef.current?.focus();
                            }}
                            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-md hover:bg-zinc-100 transition-colors cursor-pointer"
                            title="Clear search"
                          >
                            <X size={13} strokeWidth={2.5} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsSearchOpen(false)}
                          className="p-1 text-zinc-400 hover:text-zinc-700 rounded-md hover:bg-zinc-100 transition-colors cursor-pointer"
                          title="Close popup"
                        >
                          <X size={14} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                    {searchTerm && (
                      <div className="mt-2.5 pt-2 border-t border-zinc-100 flex items-center justify-between text-[11px] font-bold text-zinc-500 px-1">
                        <span>Found <span className="text-[#9E1B1D] font-black">{filteredData.length}</span> matching rows</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm('');
                            setCurrentPage(1);
                            if (onSearch) onSearch('');
                            setIsSearchOpen(false);
                          }}
                          className="text-rose-600 hover:text-rose-700 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Right Action */}
            {rightAction && (
              <div className="shrink-0 flex items-center">
                {rightAction}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active User Updates Filter Banner */}
      {appliedUserFilter && (
        <div className="mx-4 my-2 md:mx-6 px-3.5 py-2 bg-gradient-to-r from-[#FFF1F1] to-white border border-[#C82A2B]/20 rounded-xl flex items-center justify-between gap-3 text-xs shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2 text-zinc-800 min-w-0">
            <CalendarCheck size={15} className="text-[#9E1B1D] shrink-0" strokeWidth={2.5} />
            <span className="font-extrabold text-zinc-500 text-[10px] uppercase tracking-wider shrink-0">User Updates:</span>
            <span className="text-[#9E1B1D] font-black truncate">{appliedUserFilter.summary}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppliedUserFilter(null)}
            className="px-2 py-0.5 text-[10px] font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shrink-0"
            title="Clear user updates filter"
          >
            <X size={11} strokeWidth={2.5} />
            <span>Clear Filter</span>
          </button>
        </div>
      )}

      {/* Table Body */}
      <div className="flex-1 min-h-0 overflow-auto relative custom-scrollbar">
        <table className="w-full text-left border-collapse min-w-full">
          <thead className="sticky top-0 z-20 bg-zinc-50 shadow-[0_1px_0_0_rgba(228,228,231,1)]">
            {(() => {
              const renderHeaderCell = (col: Column<T>, idx: number, rowSpan?: number) => {
                const isAction = typeof col.header === 'string' && (col.header.toLowerCase() === 'actions' || col.header.toLowerCase() === 'action');
                const isLast = idx === columns.length - 1;
                const isCollapsed = col.className?.includes('!w-0');
                const isSticky = (isAction || isLast) && !isCollapsed;
                const isSortable = col.sortable !== false && !isAction && !isCollapsed;
                const isSorted = sortColumnIndex === idx;
                const isDateCol = isDateColumn(col);
                const isStatusCol = isStatusColumn(col) || isIdColumn(col); // ID columns centre the same way
                const isRightAligned = !isDateCol && !isStatusCol && col.className?.includes('text-right');
                const isLeftAligned = !isDateCol && !isStatusCol && col.className?.includes('text-left');
                const cleanedHeaderClass = (isDateCol || isStatusCol)
                  ? (col.className || '').replace(/\btext-left\b/g, '').replace(/\btext-right\b/g, '') 
                  : (col.className || '');

                return (
                  <th 
                    key={idx} 
                    rowSpan={rowSpan}
                    onClick={() => isSortable && handleSort(idx)}
                    aria-sort={isSorted ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                    title={isSortable ? `Click to sort by ${typeof col.header === 'string' ? col.header : 'column'} (${isSorted && sortDirection === 'asc' ? 'Descending' : 'Ascending'})` : undefined}
                    className={`transition-all duration-300 ease-in-out px-4 py-2 md:py-2.5 text-[10px] md:text-[11px] font-black tracking-[0.12em] uppercase whitespace-nowrap select-none border-r border-zinc-200/60 last:border-r-0 align-middle ${
                      isLeftAligned ? 'text-left' : isRightAligned ? 'text-right' : 'text-center'
                    } ${
                      isSortable 
                        ? 'cursor-pointer hover:bg-zinc-200/50 hover:text-zinc-900 group/th' 
                        : ''
                    } ${
                      isSorted 
                        ? 'bg-[#FFF1F1] text-[#9E1B1D] border-b-2 border-b-[#C82A2B]' 
                        : 'text-zinc-600'
                    } ${
                      isSticky ? 'sticky right-0 bg-zinc-50 z-30 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.06)]' : ''
                    } ${cleanedHeaderClass}`}
                  >
                    <div className={`flex items-center ${isRightAligned ? 'justify-end' : isLeftAligned ? 'justify-start' : 'justify-center'} gap-1.5 w-full ${isRightAligned ? 'text-right' : isLeftAligned ? 'text-left' : 'text-center'}`}>
                      <span className={`truncate ${isRightAligned ? 'text-right' : isLeftAligned ? 'text-left' : 'text-center'}`}>{col.header}</span>
                      {isSortable && (
                        <span className="inline-flex items-center shrink-0 ml-1">
                          {isSorted ? (
                            sortDirection === 'asc' ? (
                              <ArrowUp size={13} strokeWidth={3} className="text-[#9E1B1D] animate-in fade-in zoom-in-75 duration-150" />
                            ) : (
                              <ArrowDown size={13} strokeWidth={3} className="text-[#9E1B1D] animate-in fade-in zoom-in-75 duration-150" />
                            )
                          ) : (
                            <ArrowUpDown size={12} strokeWidth={2} className="text-zinc-400 opacity-0 group-hover/th:opacity-100 transition-opacity" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              };

              if (headerGroups && headerGroups.length > 0) {
                let colIdxTop = 0;
                let colIdxSub = 0;
                return (
                  <>
                    <tr className="bg-zinc-100/70 border-b border-zinc-200">
                      {headerGroups.map((grp, gIdx) => {
                        const span = grp.colSpan || 1;
                        if (span === 1) {
                          const col = columns[colIdxTop];
                          const el = col ? renderHeaderCell(col, colIdxTop, 2) : null;
                          colIdxTop += 1;
                          return el;
                        } else {
                          colIdxTop += span;
                          return (
                            <th
                              key={`grp-${gIdx}`}
                              colSpan={span}
                              className={`px-4 py-2 text-[10px] md:text-[11px] font-black tracking-[0.14em] uppercase text-center border-r border-b border-zinc-200/80 select-none bg-zinc-200/50 text-zinc-800 ${grp.className || ''}`}
                            >
                              <div className="flex items-center justify-center gap-2">
                                <span>{grp.header}</span>
                              </div>
                            </th>
                          );
                        }
                      })}
                    </tr>
                    <tr className="bg-zinc-50 border-b border-zinc-200">
                      {headerGroups.flatMap((grp) => {
                        const span = grp.colSpan || 1;
                        if (span === 1) {
                          colIdxSub += 1;
                          return [];
                        } else {
                          const cells = [];
                          for (let i = 0; i < span; i++) {
                            const cIndex = colIdxSub;
                            const col = columns[cIndex];
                            if (col) {
                              cells.push(renderHeaderCell(col, cIndex, 1));
                            }
                            colIdxSub += 1;
                          }
                          return cells;
                        }
                      })}
                    </tr>
                  </>
                );
              }

              return (
                <tr className="bg-zinc-100/70 border-b border-zinc-200">
                  {onReorder && <th className="w-9 px-2 py-2.5" />}
                  {columns.map((col, idx) => renderHeaderCell(col, idx))}
                </tr>
              );
            })()}
          </thead>
          <tbody className="divide-y divide-zinc-200/50">
            {isLoading ? (
              [...Array(5)].map((_, i) => (
                <tr key={i} className="animate-pulse border-b border-zinc-200/50">
                  {onReorder && <td className="w-9 px-2" />}
                  {columns.map((col, j) => {
                    const isAction = typeof col.header === 'string' && (col.header.toLowerCase() === 'actions' || col.header.toLowerCase() === 'action');
                    const isLast = j === columns.length - 1;
                    const isCollapsed = col.className?.includes('!w-0');
                    const isSticky = (isAction || isLast) && !isCollapsed;
                    const isDateCol = isDateColumn(col);
                    const isStatusCol = isStatusColumn(col) || isIdColumn(col);
                    const isCenterCol = isDateCol || isStatusCol || col.className?.includes('text-center');
                    return (
                      <td 
                        key={j} 
                        className={`transition-all duration-300 ease-in-out px-4 py-2 md:py-2.5 align-middle ${
                          isSticky ? 'sticky right-0 bg-white z-10 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.06)]' : ''
                        } ${isCenterCol ? 'text-center' : ''} ${col.className || ''}`}
                      >
                        <div className={`h-5 bg-zinc-100 rounded-xl w-3/4 ${isCenterCol ? 'mx-auto' : ''}`} />
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : paginatedData.length > 0 ? (
              paginatedData.map((item) => {
                const customRowClass = rowClassName ? (rowClassName(item) || '') : '';
                const hasRedShade = customRowClass.includes('rose') || customRowClass.includes('red');
                const isClickable = Boolean(onRowClick);
                const canDrag = Boolean(onReorder) && !searchTerm.trim() && sortColumnIndex === null;
                const isDragOver = canDrag && dragOverId === item.id && draggedId !== item.id;
                return (
                  <tr 
                    key={item.id} 
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDraggedId(item.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (!canDrag || draggedId === null) return;
                      e.preventDefault();
                      if (dragOverId !== item.id) setDragOverId(item.id);
                    }}
                    onDrop={(e) => {
                      if (!canDrag || draggedId === null || !onReorder) return;
                      e.preventDefault();
                      const fromIdx = data.findIndex((d) => d.id === draggedId);
                      const toIdx = data.findIndex((d) => d.id === item.id);
                      if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
                        const next = [...data];
                        const [moved] = next.splice(fromIdx, 1);
                        next.splice(toIdx, 0, moved);
                        onReorder(next);
                      }
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest('button, a, input, select, textarea, [data-prevent-row-click]')) {
                        return;
                      }
                      if (onRowClick) onRowClick(item);
                    }}
                    className={`transition-colors group border-b border-zinc-200/50 ${
                      isClickable 
                        ? 'cursor-pointer hover:bg-[#FFE5E5] hover:shadow-2xs' 
                        : 'hover:bg-zinc-100/90 hover:shadow-2xs'
                    } ${isDragOver ? 'border-t-2 border-t-[#C82A2B] bg-red-50/40' : ''} ${customRowClass}`}
                  >
                    {onReorder && (
                      <td
                        className="w-9 px-2 py-1.5 text-center align-middle text-zinc-400 hover:text-zinc-700 cursor-grab active:cursor-grabbing"
                        data-prevent-row-click="true"
                        title={canDrag ? 'Drag to reorder' : 'Clear search/sort to reorder'}
                      >
                        <GripVertical size={15} className="mx-auto" />
                      </td>
                    )}
                    {columns.map((col, idx) => {
                      const isAction = typeof col.header === 'string' && (col.header.toLowerCase() === 'actions' || col.header.toLowerCase() === 'action');
                      const isLast = idx === columns.length - 1;
                      const isFirst = idx === 0;
                      const isCollapsed = col.className?.includes('!w-0');
                      const isSticky = (isAction || isLast) && !isCollapsed;
                      const isSorted = sortColumnIndex === idx;
                      const isDateCol = isDateColumn(col);
                      const isStatusCol = isStatusColumn(col) || isIdColumn(col); // ID columns centre the same way
                      const isRightAligned = !isDateCol && !isStatusCol && col.className?.includes('text-right');
                      const isLeftAligned = !isDateCol && !isStatusCol && col.className?.includes('text-left');
                      const isCenterCol = isDateCol || isStatusCol || col.className?.includes('text-center');

                      const alignmentClass = (isDateCol || isStatusCol)
                        ? `text-center align-middle [&>*]:mx-auto [&>*]:text-center [&>*]:justify-center [&_.flex]:justify-center [&_.inline-flex]:justify-center [&_.flex]:mx-auto [&_.inline-flex]:mx-auto ${
                            isDateCol ? '!font-bold [&>*]:!font-bold [&_span]:!font-bold [&_p]:!font-bold [&_div]:!font-bold text-zinc-800' : ''
                          }`
                        : col.className?.includes('text-center')
                          ? 'text-center align-middle [&>.flex]:justify-center [&>.inline-flex]:justify-center'
                          : isRightAligned
                            ? 'text-right align-middle'
                            : isLeftAligned
                              ? 'text-left align-middle'
                              : 'align-middle';

                      const cleanedColClass = (isDateCol || isStatusCol)
                        ? (col.className || '').replace(/\btext-left\b/g, '').replace(/\btext-right\b/g, '')
                        : (col.className || '');

                      return (
                        <td 
                          key={idx} 
                          className={`transition-all duration-300 ease-in-out px-4 py-1.5 md:py-2 text-xs md:text-sm font-medium text-foreground align-middle ${
                            isSorted && !hasRedShade ? 'bg-red-50/20 font-semibold' : ''
                          } ${
                            isSticky 
                              ? `sticky right-0 ${
                                  hasRedShade 
                                    ? 'bg-rose-50/95 group-hover:bg-rose-100' 
                                    : isClickable 
                                      ? 'bg-white group-hover:bg-[#FFE5E5]' 
                                      : 'bg-white group-hover:bg-zinc-100/90'
                                } z-10 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.06)] transition-colors` 
                              : ''
                          } ${
                            isFirst && hasRedShade ? 'border-l-4 border-l-rose-500 shadow-[inset_4px_0_0_0_#f43f5e]' : ''
                          } ${alignmentClass} ${cleanedColClass}`}
                        >
                          {typeof col.accessor === 'function' 
                            ? col.accessor(item) 
                            : (item[col.accessor] as React.ReactNode)
                          }
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={columns.length} className="p-8 md:p-12 text-center">
                   <div className="flex flex-col items-center gap-3">
                     <div className="w-12 h-12 rounded-2xl bg-zinc-50 border border-zinc-100 flex items-center justify-center text-zinc-300">
                       <Search size={24} />
                     </div>
                     <p className="text-base font-black text-zinc-900">
                       {searchTerm 
                         ? `No records matching "${searchTerm}"` 
                         : (emptyMessage || (title ? `No ${title.toLowerCase().replace(/directory|table|registry|management|hub/gi, '').trim() || 'data'} available to display` : 'No data available to display'))}
                     </p>
                     <p className="text-xs text-zinc-400 font-medium max-w-sm">
                       {searchTerm 
                         ? 'Try adjusting your search criteria or clearing filters.' 
                         : 'There are currently no records available in this table.'}
                     </p>
                   </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modern Footer */}
      <div className="px-4 py-3 md:px-6 md:py-3.5 border-t border-zinc-200 flex flex-col md:flex-row justify-between items-center gap-3 bg-zinc-50/60 transition-colors mt-auto shrink-0">
        <div className="flex flex-wrap items-center gap-3.5 w-full md:w-auto justify-between md:justify-start">
          <span className="text-[10px] md:text-[11px] text-zinc-500 font-black uppercase tracking-[0.2em] text-center md:text-left">
            Showing <span className="text-[#9E1B1D] text-sm md:text-base font-black">{sortedData.length === 0 ? 0 : Math.min(sortedData.length, (currentPage - 1) * currentPageSize + 1)}</span> to <span className="text-[#9E1B1D] text-sm md:text-base font-black">{Math.min(sortedData.length, currentPage * currentPageSize)}</span> of <span className="text-[#9E1B1D] text-xs md:text-sm font-black">{sortedData.length}</span> entries
          </span>

          {/* Option to choose number of datas (10, 20, 30, 50) */}
          {!hidePageSizeSelector && (
            <div className="flex items-center gap-2 pl-0 sm:pl-3 sm:border-l sm:border-zinc-200">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500">Rows:</span>

              {/* Quick Segmented Pill Options */}
              <div className="inline-flex items-center bg-white p-0.5 rounded-xl border border-zinc-200 shadow-2xs">
                {resolvedPageSizeOptions.map((size) => {
                  const isSelected = currentPageSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setCurrentPageSize(size);
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-[#C82A2B] text-white shadow-xs'
                          : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                      }`}
                      title={`Display ${size} rows per page`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>

              {/* Modern Dropdown Style Selector */}
              {!hidePageSizeDropdown && (
                <div className="relative inline-block text-left" ref={pageSizeDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setIsPageSizeOpen(prev => !prev)}
                    className={`h-7 px-2.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer select-none shadow-2xs ${
                      isPageSizeOpen
                        ? 'bg-[#FFF1F1] text-[#9E1B1D] border-[#C82A2B] ring-2 ring-[#C82A2B]/20'
                        : 'bg-white border-zinc-200 hover:border-[#C82A2B]/60 hover:bg-zinc-50 text-zinc-800'
                    }`}
                    title="Select rows per page"
                  >
                    <span>{currentPageSize} / page</span>
                    <ChevronDown size={12} className={`text-[#9E1B1D] transition-transform duration-200 ${isPageSizeOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isPageSizeOpen && (
                    <div className="absolute left-0 bottom-full mb-1.5 z-50 w-32 bg-white rounded-2xl shadow-xl border border-zinc-200 p-1.5 animate-in fade-in zoom-in-95 duration-150 ring-4 ring-[#C82A2B]/10">
                      <div className="px-2 py-1 text-[9px] font-black uppercase tracking-wider text-zinc-400 border-b border-zinc-100 mb-1">
                        Rows per page
                      </div>
                      {resolvedPageSizeOptions.map((size) => {
                        const isSelected = currentPageSize === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() => {
                              setCurrentPageSize(size);
                              setCurrentPage(1);
                              setIsPageSizeOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-bold text-left flex items-center justify-between transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#C82A2B] text-white font-black shadow-xs'
                                : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                            }`}
                          >
                            <span>{size} records</span>
                            {isSelected && <Check size={13} strokeWidth={3} className="text-white" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Prev / Next Pagination Controls */}
        <div className="flex items-center gap-2 md:gap-2.5 w-full md:w-auto justify-end">
          <Button 
            variant="secondary" 
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            className="flex-1 md:flex-initial px-4 md:px-5 py-2 h-auto text-[10px] md:text-[11px] font-black tracking-widest rounded-xl border-border bg-white group uppercase disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Prev
          </Button>
          <div className="flex items-center px-2 text-[10px] md:text-[11px] font-black text-zinc-500 whitespace-nowrap">
            <span>Page <strong className="text-[#9E1B1D] text-xs font-black">{totalPages === 0 ? 0 : currentPage}</strong> of <strong className="text-zinc-900 text-xs font-black">{totalPages}</strong></span>
          </div>
          <Button 
             variant="secondary" 
             disabled={currentPage === totalPages || totalPages === 0}
             onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
             className="flex-1 md:flex-initial px-4 md:px-5 py-2 h-auto text-[10px] md:text-[11px] font-black tracking-widest rounded-xl border-border bg-white group uppercase disabled:opacity-30 cursor-pointer"
          >
            Next
            <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Button>
        </div>
      </div>

      {/* User Updates & Activity Report Modal */}
      {enableUserReport && (
        <UserActivityReportModal
          isOpen={isUserReportOpen}
          onClose={() => setIsUserReportOpen(false)}
          data={data}
          title={title || 'Table Records'}
          isFilterApplied={Boolean(appliedUserFilter)}
          onApplyFilter={(filteredItems, summary) => {
            setAppliedUserFilter({ items: filteredItems, summary });
            setCurrentPage(1);
          }}
          onClearFilter={() => setAppliedUserFilter(null)}
        />
      )}
    </div>
  );
}
