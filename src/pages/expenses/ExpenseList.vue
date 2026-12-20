<script setup lang="ts">
import { h, ref, computed, onMounted, onUnmounted } from 'vue'
import {
  NConfigProvider, NCard, NDataTable, NButton, NSpace, NInput, NPopconfirm, NSelect, NSpin,
  NModal, NForm, NFormItem, NDatePicker, NIcon, NPagination, NTooltip, useMessage,
  idID, dateIdID,
} from 'naive-ui'
import { Search, Folder, Plus, Calendar, FileText, CurrencyDollar, Edit, Trash, User, Refresh } from '@vicons/tabler'
import { expenseApi } from '../../api'

const message = useMessage()
const loading = ref(false)
const data = ref<any[]>([])
const categories = ref<any[]>([])
const total = ref(0)
const totalAmount = ref(0)
const page = ref(1)
const pageSize = ref(20)
const deletingId = ref<string | null>(null)
const deletingCatId = ref<string | null>(null)

interface CategorySummaryItem {
  category_id?: string | null
  category_name: string
  color: string
  total_amount: number
  count: number
  percentage: number
}
interface ExpenseSummaryData {
  total_expense: number
  total_count: number
  average_expense: number
  max_expense: number
  by_category: CategorySummaryItem[]
}
const summary = ref<ExpenseSummaryData>({
  total_expense: 0,
  total_count: 0,
  average_expense: 0,
  max_expense: 0,
  by_category: [],
})

type PeriodPreset = 'all' | 'this_month' | 'last_month' | 'last_3_months' | 'this_year' | 'custom'
const periodPreset = ref<PeriodPreset>('all')
const customRange = ref<[string, string] | null>(null)
const selectedCategory = ref<string | null>(null)
const search = ref('')

const showModal = ref(false)
const showCatModal = ref(false)
const saving = ref(false)
const savingCat = ref(false)
const editId = ref<string | null>(null)
const editCatId = ref<string | null>(null)
const isMobile = ref(window.innerWidth < 1024)
function onResize() { isMobile.value = window.innerWidth < 1024 }
onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))

// ── Pure local calendar date helpers (ZERO UTC / toISOString H-1 shift!) ──
const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function toLocalYMD(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getTodayYMD(): string {
  return toLocalYMD(new Date())
}

function extractYMD(raw?: string | null): string {
  if (!raw) return ''
  const match = String(raw).match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : ''
}

function parseYMDParts(raw?: string | null): { y: number; m: number; d: number; dow: number } | null {
  const ymd = extractYMD(raw)
  if (!ymd) return null
  const [y, m, d] = ymd.split('-').map(Number)
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null
  const dow = new Date(y, m - 1, d).getDay()
  return { y, m, d, dow }
}

function formatDateShortID(raw?: string | null): string {
  const p = parseYMDParts(raw)
  if (!p) return '-'
  return `${String(p.d).padStart(2, '0')} ${BULAN_PENDEK[p.m - 1]} ${p.y}`
}

function formatDateFullID(raw?: string | null): string {
  const p = parseYMDParts(raw)
  if (!p) return '-'
  return `${HARI_PANJANG[p.dow]}, ${p.d} ${BULAN_PANJANG[p.m - 1]} ${p.y}`
}

function formatDayShortID(raw?: string | null): string {
  const p = parseYMDParts(raw)
  return p ? HARI_PENDEK[p.dow] : ''
}

function formatRp(v?: number | null): string {
  return 'Rp ' + Number(v || 0).toLocaleString('id-ID')
}

const fmtInputRp = (v: number | null) => (v != null && v > 0 ? v.toLocaleString('id-ID') : '')
const parseInputRp = (s: string) => {
  const digits = s.replace(/[^\d]/g, '')
  if (!digits) return 0
  return parseInt(digits, 10)
}

const periodOptions = [
  { label: 'Semua Periode', value: 'all' },
  { label: 'Bulan Ini', value: 'this_month' },
  { label: 'Bulan Lalu', value: 'last_month' },
  { label: '3 Bulan Terakhir', value: 'last_3_months' },
  { label: 'Tahun Ini', value: 'this_year' },
  { label: 'Pilih Rentang Tanggal', value: 'custom' },
]

function computePeriodRange(): { start_date?: string; end_date?: string } {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  switch (periodPreset.value) {
    case 'this_month':
      return {
        start_date: toLocalYMD(new Date(y, m, 1)),
        end_date: toLocalYMD(new Date(y, m + 1, 0)),
      }
    case 'last_month':
      return {
        start_date: toLocalYMD(new Date(y, m - 1, 1)),
        end_date: toLocalYMD(new Date(y, m, 0)),
      }
    case 'last_3_months':
      return {
        start_date: toLocalYMD(new Date(y, m - 2, 1)),
        end_date: toLocalYMD(new Date(y, m + 1, 0)),
      }
    case 'this_year':
      return {
        start_date: `${y}-01-01`,
        end_date: `${y}-12-31`,
      }
    case 'custom':
      if (customRange.value && customRange.value[0] && customRange.value[1]) {
        return { start_date: customRange.value[0], end_date: customRange.value[1] }
      }
      return {}
    default:
      return {}
  }
}

const activePeriodLabel = computed(() => {
  const range = computePeriodRange()
  if (!range.start_date && !range.end_date) return 'Semua Periode'
  if (periodPreset.value === 'this_month') {
    const now = new Date()
    return `${BULAN_PANJANG[now.getMonth()]} ${now.getFullYear()}`
  }
  if (periodPreset.value === 'last_month') {
    const prev = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)
    return `${BULAN_PANJANG[prev.getMonth()]} ${prev.getFullYear()}`
  }
  if (periodPreset.value === 'this_year') return `Tahun ${new Date().getFullYear()}`
  if (range.start_date && range.end_date) {
    return `${formatDateShortID(range.start_date)} – ${formatDateShortID(range.end_date)}`
  }
  return 'Semua Periode'
})

const hasActiveFilters = computed(() =>
  periodPreset.value !== 'all' || !!selectedCategory.value || search.value.trim() !== ''
)

const topCategory = computed(() => summary.value.by_category[0] || null)

const rangeText = computed(() => {
  if (total.value === 0) return '0 pengeluaran'
  const start = (page.value - 1) * pageSize.value + 1
  const end = Math.min(page.value * pageSize.value, total.value)
  return `Menampilkan ${start}–${end} dari ${total.value} pengeluaran`
})

const form = ref({
  category_id: null as string | null,
  amount: 0,
  description: '',
  expense_date: getTodayYMD(),
  receipt_url: '',
})
const amountDisplay = ref('')
function onAmountInput(val: string) {
  const num = parseInputRp(val)
  form.value.amount = num
  amountDisplay.value = fmtInputRp(num)
}
function syncAmountDisplay() {
  amountDisplay.value = fmtInputRp(form.value.amount)
}

function resetForm() {
  form.value = {
    category_id: null,
    amount: 0,
    description: '',
    expense_date: getTodayYMD(),
    receipt_url: '',
  }
  editId.value = null
  amountDisplay.value = ''
}

const presetColors = ['#EF4444', '#F97316', '#F59E0B', '#10B981', '#06B6D4', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#6B7280']
const catForm = ref({ name: '', color: '#3B82F6' })

const catOptions = computed(() =>
  categories.value.map((c: any) => ({
    label: c.name,
    value: c.id,
    color: c.color || '#6B7280',
  }))
)

const filterCatOptions = computed(() => [
  ...catOptions.value,
  { label: 'Tanpa Kategori', value: 'uncategorized', color: '#94A3B8' },
])

function isHttpUrl(val?: string | null): boolean {
  if (!val) return false
  return /^https?:\/\//i.test(val.trim())
}

function catBadgeStyle(color?: string) {
  const c = color || '#6B7280'
  return {
    backgroundColor: `${c}1A`,
    color: c,
    borderColor: `${c}40`,
  }
}

const columns = [
  {
    title: 'Tanggal',
    key: 'expense_date',
    width: 145,
    render: (r: any) => h(NTooltip, { trigger: 'hover' }, {
      trigger: () => h('div', { class: 'date-cell' }, [
        h('span', { class: 'date-main' }, formatDateShortID(r.expense_date)),
        h('span', { class: 'date-day' }, formatDayShortID(r.expense_date)),
      ]),
      default: () => formatDateFullID(r.expense_date),
    }),
  },
  {
    title: 'Kategori',
    key: 'category',
    width: 155,
    render: (r: any) => {
      const name = r.category?.name || 'Tanpa Kategori'
      const color = r.category?.color || '#94A3B8'
      return h('span', { class: 'cat-pill', style: catBadgeStyle(color) }, [
        h('span', { class: 'cat-dot', style: { backgroundColor: color } }),
        h('span', { class: 'cat-pill-text' }, name),
      ])
    },
  },
  {
    title: 'Deskripsi',
    key: 'description',
    minWidth: 220,
    render: (r: any) => h('div', { class: 'desc-cell' }, [
      h('div', { class: 'desc-main', title: r.description }, r.description || '-'),
      r.created_by_name
        ? h('div', { class: 'desc-sub' }, `Dicatat oleh ${r.created_by_name}`)
        : null,
    ]),
  },
  {
    title: 'No. Kuitansi',
    key: 'receipt_url',
    width: 145,
    ellipsis: { tooltip: true },
    render: (r: any) => {
      if (!r.receipt_url) return h('span', { style: 'opacity:0.4' }, '-')
      if (isHttpUrl(r.receipt_url)) {
        return h('a', { href: r.receipt_url, target: '_blank', rel: 'noopener noreferrer', class: 'receipt-link' }, 'Lihat Kuitansi')
      }
      return h('span', { class: 'receipt-code' }, r.receipt_url)
    },
  },
  {
    title: 'Jumlah',
    key: 'amount',
    width: 150,
    align: 'right' as const,
    render: (r: any) => h('span', { class: 'amount-cell' }, formatRp(r.amount)),
  },
  {
    title: 'Aksi',
    key: 'actions',
    width: 96,
    fixed: 'right' as const,
    render: (r: any) => h(NSpace, { size: 'small' }, () => [
      h(NButton, {
        size: 'tiny', type: 'warning', title: 'Edit',
        disabled: deletingId.value !== null,
        onClick: () => openEdit(r),
        renderIcon: () => h('span', { innerHTML: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>' }),
      }),
      h(NPopconfirm, { onPositiveClick: () => { void handleDelete(r.id) } }, {
        trigger: () => h(NButton, {
          size: 'tiny', type: 'error', title: 'Hapus',
          loading: deletingId.value === r.id,
          disabled: deletingId.value !== null,
          renderIcon: () => h('span', { innerHTML: '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>' }),
        }),
        default: () => 'Yakin hapus pengeluaran ini?',
      }),
    ]),
  },
]

function openEdit(r: any) {
  editId.value = r.id
  form.value = {
    category_id: r.category_id || null,
    amount: r.amount || 0,
    description: r.description || '',
    expense_date: extractYMD(r.expense_date) || getTodayYMD(),
    receipt_url: r.receipt_url || '',
  }
  amountDisplay.value = fmtInputRp(form.value.amount)
  showModal.value = true
}

async function handleSave() {
  const desc = form.value.description.trim()
  if (!desc) { message.warning('Deskripsi wajib diisi'); return }
  if (desc.length > 200) { message.warning('Deskripsi maksimal 200 karakter'); return }
  if (!form.value.amount || form.value.amount <= 0) { message.warning('Jumlah harus lebih dari 0'); return }
  const dateStr = extractYMD(form.value.expense_date)
  if (!dateStr) { message.warning('Tanggal pengeluaran wajib diisi'); return }

  saving.value = true
  try {
    const payload = {
      category_id: form.value.category_id || null,
      amount: form.value.amount,
      description: desc,
      expense_date: dateStr,
      receipt_url: form.value.receipt_url.trim(),
    }
    if (editId.value) {
      await expenseApi.update(editId.value, payload)
      message.success('Pengeluaran diperbarui')
    } else {
      await expenseApi.create(payload)
      message.success('Pengeluaran ditambahkan')
    }
    showModal.value = false
    resetForm()
    await fetchAll()
  } catch (e: any) {
    message.error(e.response?.data?.error || 'Gagal menyimpan pengeluaran')
  } finally {
    saving.value = false
  }
}

async function handleSaveCat() {
  const name = catForm.value.name.trim()
  if (!name) { message.warning('Nama kategori wajib diisi'); return }
  if (name.length > 50) { message.warning('Nama kategori maksimal 50 karakter'); return }
  const color = (catForm.value.color || '#6B7280').trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) { message.warning('Format warna harus hex, contoh #3B82F6'); return }

  savingCat.value = true
  try {
    if (editCatId.value) {
      await expenseApi.updateCategory(editCatId.value, { name, color })
      message.success('Kategori diperbarui')
    } else {
      await expenseApi.createCategory({ name, color })
      message.success('Kategori ditambahkan')
    }
    resetCatForm()
    await fetchAll()
  } catch (e: any) {
    message.error(e.response?.data?.error || 'Gagal menyimpan kategori')
  } finally {
    savingCat.value = false
  }
}

function resetCatForm() {
  catForm.value = { name: '', color: '#3B82F6' }
  editCatId.value = null
}

function openEditCat(cat: any) {
  editCatId.value = cat.id
  catForm.value = { name: cat.name, color: cat.color || '#6B7280' }
}

async function handleDeleteCat(id: string) {
  if (deletingCatId.value) return
  deletingCatId.value = id
  try {
    await expenseApi.deleteCategory(id)
    message.success('Kategori dihapus')
    if (editCatId.value === id) resetCatForm()
    if (selectedCategory.value === id) selectedCategory.value = null
    await fetchAll()
  } catch (e: any) {
    message.error(e.response?.data?.error || 'Gagal menghapus kategori')
  } finally {
    deletingCatId.value = null
  }
}

async function handleDelete(id: string) {
  if (deletingId.value) return
  deletingId.value = id
  try {
    await expenseApi.delete(id)
    message.success('Pengeluaran dihapus')
    if (data.value.length === 1 && page.value > 1) {
      page.value -= 1
    }
    await fetchAll()
  } catch (e: any) {
    message.error(e.response?.data?.error || 'Gagal menghapus pengeluaran')
  } finally {
    deletingId.value = null
  }
}

function buildQueryParams() {
  const range = computePeriodRange()
  const params: Record<string, any> = {
    page: page.value,
    per_page: pageSize.value,
  }
  if (search.value.trim()) params.search = search.value.trim()
  if (selectedCategory.value) params.category_id = selectedCategory.value
  if (range.start_date) params.start_date = range.start_date
  if (range.end_date) params.end_date = range.end_date
  return params
}

async function fetchAll() {
  loading.value = true
  try {
    const params = buildQueryParams()
    const summaryParams: Record<string, any> = {}
    if (params.search) summaryParams.search = params.search
    if (params.category_id) summaryParams.category_id = params.category_id
    if (params.start_date) summaryParams.start_date = params.start_date
    if (params.end_date) summaryParams.end_date = params.end_date

    const [expRes, sumRes, catRes] = await Promise.all([
      expenseApi.list(params),
      expenseApi.summary(summaryParams),
      expenseApi.categories(),
    ])
    data.value = expRes.data?.data || []
    total.value = expRes.data?.total || 0
    totalAmount.value = expRes.data?.total_amount || 0
    summary.value = {
      total_expense: sumRes.data?.total_expense || 0,
      total_count: sumRes.data?.total_count || 0,
      average_expense: sumRes.data?.average_expense || 0,
      max_expense: sumRes.data?.max_expense || 0,
      by_category: sumRes.data?.by_category || [],
    }
    categories.value = catRes.data?.data || []
  } catch {
    message.error('Gagal memuat data pengeluaran')
  } finally {
    loading.value = false
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchAll()
  }, 350)
}

function onPeriodChange(val: PeriodPreset) {
  periodPreset.value = val
  if (val === 'custom' && !customRange.value) {
    const now = new Date()
    customRange.value = [
      toLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1)),
      toLocalYMD(now),
    ]
  }
  page.value = 1
  fetchAll()
}

function onCustomRangeChange() {
  page.value = 1
  fetchAll()
}

function onCategoryFilterChange() {
  page.value = 1
  fetchAll()
}

function toggleCategoryChip(catId?: string | null) {
  const key = catId || 'uncategorized'
  selectedCategory.value = selectedCategory.value === key ? null : key
  page.value = 1
  fetchAll()
}

function resetFilters() {
  periodPreset.value = 'all'
  customRange.value = null
  selectedCategory.value = null
  search.value = ''
  page.value = 1
  fetchAll()
}

function onPageChange(p: number) {
  page.value = p
  fetchAll()
}

function onPageSizeChange(ps: number) {
  pageSize.value = ps
  page.value = 1
  fetchAll()
}

onMounted(fetchAll)
</script>

<template>
  <n-config-provider :locale="idID" :date-locale="dateIdID">
    <div class="exp-page">
      <!-- Header -->
      <div class="page-header">
        <div class="title-block">
          <h2 class="page-title">Pengeluaran</h2>
          <span class="page-subtitle">{{ activePeriodLabel }} · {{ total }} transaksi</span>
        </div>
        <div class="header-actions">
          <n-button @click="showCatModal = true" class="cat-btn">
            <template #icon><n-icon :component="Folder" :size="16" /></template>
            <span class="btn-text">Kategori ({{ categories.length }})</span>
          </n-button>
          <n-button type="primary" @click="resetForm(); showModal = true" class="add-btn">
            <template #icon><n-icon :component="Plus" :size="16" /></template>
            <span class="btn-text">Tambah Pengeluaran</span>
          </n-button>
        </div>
      </div>

      <!-- Summary KPI Strip -->
      <div class="kpi-grid">
        <div class="kpi-card kpi-primary">
          <div class="kpi-label">Total Pengeluaran</div>
          <div class="kpi-value kpi-red">{{ formatRp(summary.total_expense) }}</div>
          <div class="kpi-sub">{{ activePeriodLabel }}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Jumlah Transaksi</div>
          <div class="kpi-value">{{ summary.total_count.toLocaleString('id-ID') }}</div>
          <div class="kpi-sub">{{ summary.by_category.length }} kategori aktif</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Rata-rata / Transaksi</div>
          <div class="kpi-value">{{ formatRp(summary.average_expense) }}</div>
          <div class="kpi-sub">Tertinggi {{ formatRp(summary.max_expense) }}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Kategori Terbesar</div>
          <template v-if="topCategory">
            <div class="kpi-value kpi-cat">
              <span class="cat-dot-lg" :style="{ backgroundColor: topCategory.color || '#6B7280' }"></span>
              <span class="kpi-cat-name">{{ topCategory.category_name }}</span>
            </div>
            <div class="kpi-sub">{{ formatRp(topCategory.total_amount) }} ({{ topCategory.percentage }}%)</div>
          </template>
          <template v-else>
            <div class="kpi-value">-</div>
            <div class="kpi-sub">Belum ada data</div>
          </template>
        </div>
      </div>

      <!-- Category Breakdown Chips -->
      <div v-if="summary.by_category.length > 0" class="breakdown-bar">
        <button
          v-for="item in summary.by_category"
          :key="item.category_id || 'uncategorized'"
          type="button"
          class="breakdown-chip"
          :class="{ active: selectedCategory === (item.category_id || 'uncategorized') }"
          @click="toggleCategoryChip(item.category_id)"
          :title="`Filter kategori ${item.category_name}`"
        >
          <span class="cat-dot" :style="{ backgroundColor: item.color || '#6B7280' }"></span>
          <span class="chip-name">{{ item.category_name }}</span>
          <span class="chip-val">{{ formatRp(item.total_amount) }}</span>
          <span class="chip-pct">{{ item.percentage }}%</span>
        </button>
      </div>

      <!-- Filter Bar -->
      <div class="filter-bar">
        <n-select
          :value="periodPreset"
          :options="periodOptions"
          size="small"
          class="filter-period"
          @update:value="onPeriodChange"
        />
        <n-date-picker
          v-if="periodPreset === 'custom'"
          v-model:formatted-value="customRange"
          type="daterange"
          value-format="yyyy-MM-dd"
          format="dd MMM yyyy"
          size="small"
          clearable
          class="filter-range"
          @update:formatted-value="onCustomRangeChange"
        />
        <n-select
          v-model:value="selectedCategory"
          :options="filterCatOptions"
          placeholder="Semua Kategori"
          clearable
          filterable
          size="small"
          class="filter-cat"
          @update:value="onCategoryFilterChange"
        />
        <n-input
          v-model:value="search"
          placeholder="Cari deskripsi, kuitansi, kategori..."
          clearable
          size="small"
          class="filter-search"
          @input="onSearchInput"
          @clear="page = 1; fetchAll()"
          @keyup.enter="page = 1; fetchAll()"
        >
          <template #prefix>
            <n-icon :component="Search" :size="15" style="opacity: 0.45" />
          </template>
        </n-input>
        <n-button v-if="hasActiveFilters" size="small" quaternary @click="resetFilters">
          <template #icon><n-icon :component="Refresh" :size="15" /></template>
          Reset
        </n-button>
      </div>

      <!-- Desktop Table -->
      <n-card v-if="!isMobile" class="table-card" :bordered="true" content-style="padding: 0;">
        <n-data-table
          :columns="columns"
          :data="data"
          :loading="loading"
          :bordered="false"
          :scroll-x="820"
        />
        <div class="table-footer">
          <span class="footer-info">{{ rangeText }} · Total: <strong>{{ formatRp(totalAmount) }}</strong></span>
          <n-pagination
            v-if="total > 0"
            :page="page"
            :page-size="pageSize"
            :item-count="total"
            :page-sizes="[20, 50, 100]"
            show-size-picker
            size="small"
            @update:page="onPageChange"
            @update:page-size="onPageSizeChange"
          />
        </div>
      </n-card>

      <!-- Mobile/Tablet Cards -->
      <div v-else class="exp-list">
        <div v-if="loading" class="exp-empty"><n-spin :show="true" /></div>
        <template v-else-if="data.length">
          <div v-for="row in data" :key="row.id" class="exp-card">
            <div class="exp-card-top">
              <div class="exp-card-info">
                <div class="exp-card-desc">{{ row.description || 'Tanpa deskripsi' }}</div>
                <span class="cat-pill" :style="catBadgeStyle(row.category?.color || '#94A3B8')" style="margin-top: 4px">
                  <span class="cat-dot" :style="{ backgroundColor: row.category?.color || '#94A3B8' }"></span>
                  <span class="cat-pill-text">{{ row.category?.name || 'Tanpa Kategori' }}</span>
                </span>
              </div>
              <div class="exp-card-amount">{{ formatRp(row.amount) }}</div>
            </div>

            <div class="exp-card-meta">
              <div class="exp-meta-item">
                <n-icon :component="Calendar" :size="13" />
                {{ formatDateFullID(row.expense_date) }}
              </div>
              <div v-if="row.created_by_name" class="exp-meta-item">
                <n-icon :component="User" :size="13" />
                {{ row.created_by_name }}
              </div>
              <div v-if="row.receipt_url" class="exp-meta-item">
                <n-icon :component="FileText" :size="13" />
                <a v-if="isHttpUrl(row.receipt_url)" :href="row.receipt_url" target="_blank" rel="noopener noreferrer" class="receipt-link">Lihat Kuitansi</a>
                <span v-else>{{ row.receipt_url }}</span>
              </div>
            </div>

            <div class="exp-card-actions">
              <n-button size="tiny" type="warning" :disabled="deletingId !== null" @click="openEdit(row)">Edit</n-button>
              <n-popconfirm @positive-click="void handleDelete(row.id)">
                <template #trigger>
                  <n-button size="tiny" type="error" :loading="deletingId === row.id" :disabled="deletingId !== null">Hapus</n-button>
                </template>
                Yakin hapus pengeluaran ini?
              </n-popconfirm>
            </div>
          </div>

          <div v-if="total > pageSize" class="mobile-pagination">
            <span class="footer-info">{{ rangeText }}</span>
            <n-pagination
              :page="page"
              :page-size="pageSize"
              :item-count="total"
              simple
              size="small"
              @update:page="onPageChange"
            />
          </div>
        </template>
        <div v-else class="exp-empty">
          <n-icon :component="CurrencyDollar" :size="48" style="opacity: 0.2" />
          <span>{{ hasActiveFilters ? 'Tidak ada pengeluaran sesuai filter' : 'Belum ada pengeluaran' }}</span>
          <n-button v-if="hasActiveFilters" size="small" @click="resetFilters">Reset Filter</n-button>
        </div>
      </div>
    </div>

    <!-- Add/Edit Expense Modal -->
    <n-modal v-model:show="showModal" preset="card" :title="editId ? 'Edit Pengeluaran' : 'Tambah Pengeluaran'" :style="{ maxWidth: '480px', width: '92vw' }">
      <n-form :label-placement="isMobile ? 'top' : 'left'" :label-width="isMobile ? undefined : 120">
        <n-form-item label="Kategori">
          <n-select v-model:value="form.category_id" :options="catOptions" placeholder="Pilih kategori (opsional)" clearable filterable />
        </n-form-item>
        <n-form-item label="Tanggal" required>
          <div style="width: 100%">
            <n-date-picker
              v-model:formatted-value="form.expense_date"
              type="date"
              value-format="yyyy-MM-dd"
              format="dd MMMM yyyy"
              placeholder="Pilih tanggal"
              style="width: 100%"
            />
            <div v-if="form.expense_date" class="date-preview">
              {{ formatDateFullID(form.expense_date) }}
            </div>
          </div>
        </n-form-item>
        <n-form-item label="Jumlah" required>
          <n-input
            :value="amountDisplay"
            placeholder="0"
            inputmode="numeric"
            @input="onAmountInput"
            @blur="syncAmountDisplay"
            style="width: 100%"
          >
            <template #prefix><span style="opacity: 0.55; font-weight: 600">Rp</span></template>
          </n-input>
        </n-form-item>
        <n-form-item label="Deskripsi" required>
          <n-input v-model:value="form.description" type="textarea" :rows="2" maxlength="200" show-count placeholder="Keterangan pengeluaran" />
        </n-form-item>
        <n-form-item label="No. Kuitansi">
          <n-input v-model:value="form.receipt_url" maxlength="255" placeholder="No. kuitansi atau tautan bukti (opsional)" />
        </n-form-item>
        <div class="modal-actions">
          <n-button @click="showModal = false">Batal</n-button>
          <n-button type="primary" :loading="saving" :disabled="saving" @click="handleSave">Simpan</n-button>
        </div>
      </n-form>
    </n-modal>

    <!-- Manage Categories Modal -->
    <n-modal v-model:show="showCatModal" preset="card" title="Kelola Kategori Pengeluaran" :style="{ maxWidth: '440px', width: '92vw' }" @after-leave="resetCatForm">
      <div class="cat-list">
        <div v-if="!categories.length" class="cat-empty">Belum ada kategori</div>
        <div v-for="cat in categories" :key="cat.id" class="cat-item">
          <div class="cat-item-color" :style="{ background: cat.color || '#6B7280' }"></div>
          <div class="cat-item-info">
            <div class="cat-item-name">{{ cat.name }}</div>
            <div class="cat-item-count">{{ cat.expense_count || 0 }} pengeluaran</div>
          </div>
          <div class="cat-item-actions">
            <n-button size="tiny" quaternary title="Edit" @click="openEditCat(cat)">
              <template #icon><n-icon :component="Edit" :size="14" /></template>
            </n-button>
            <n-popconfirm @positive-click="void handleDeleteCat(cat.id)">
              <template #trigger>
                <n-button size="tiny" quaternary type="error" title="Hapus" :loading="deletingCatId === cat.id" :disabled="deletingCatId !== null">
                  <template #icon><n-icon :component="Trash" :size="14" /></template>
                </n-button>
              </template>
              Yakin hapus kategori "{{ cat.name }}"?
            </n-popconfirm>
          </div>
        </div>
      </div>

      <div class="cat-form-divider"></div>
      <div class="cat-form">
        <div class="cat-form-title">{{ editCatId ? 'Edit Kategori' : 'Tambah Kategori Baru' }}</div>
        <div class="cat-form-row">
          <n-input v-model:value="catForm.name" placeholder="Nama kategori (maks. 50 karakter)" maxlength="50" size="small" class="cat-form-name" />
          <input type="color" v-model="catForm.color" class="color-native" title="Pilih warna" />
          <n-input v-model:value="catForm.color" placeholder="#3B82F6" maxlength="7" size="small" class="cat-form-color" />
        </div>
        <div class="color-swatches">
          <button
            v-for="c in presetColors"
            :key="c"
            type="button"
            class="swatch"
            :class="{ selected: catForm.color.toUpperCase() === c }"
            :style="{ backgroundColor: c }"
            @click="catForm.color = c"
          />
        </div>
        <div class="cat-form-actions">
          <n-button v-if="editCatId" size="small" @click="resetCatForm">Batal</n-button>
          <n-button size="small" type="primary" :loading="savingCat" :disabled="savingCat" @click="handleSaveCat">
            {{ editCatId ? 'Simpan' : 'Tambah' }}
          </n-button>
        </div>
      </div>
    </n-modal>
  </n-config-provider>
</template>

<style scoped>
.exp-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.title-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
}

.page-subtitle {
  font-size: 12.5px;
  opacity: 0.6;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* ── KPI Summary Grid ── */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  border-radius: 12px;
  padding: 14px 16px;
  border: 1px solid rgba(128, 128, 128, 0.14);
  background: rgba(128, 128, 128, 0.025);
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

:root.dark .kpi-card {
  background: rgba(255, 255, 255, 0.025);
  border-color: rgba(255, 255, 255, 0.08);
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  opacity: 0.6;
}

.kpi-value {
  font-size: 18px;
  font-weight: 800;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.kpi-red { color: #dc2626; }
:root.dark .kpi-red { color: #f87171; }

.kpi-cat {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 16px;
}

.kpi-cat-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kpi-sub {
  font-size: 12px;
  opacity: 0.55;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ── Breakdown Chips ── */
.breakdown-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.breakdown-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(128, 128, 128, 0.18);
  background: transparent;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.breakdown-chip:hover {
  border-color: rgba(59, 130, 246, 0.5);
  background: rgba(59, 130, 246, 0.06);
}

.breakdown-chip.active {
  border-color: #3b82f6;
  background: rgba(59, 130, 246, 0.12);
}

.chip-name { font-weight: 600; }
.chip-val { opacity: 0.8; font-variant-numeric: tabular-nums; }
.chip-pct {
  font-size: 11px;
  opacity: 0.6;
  padding: 1px 5px;
  border-radius: 999px;
  background: rgba(128, 128, 128, 0.12);
}

/* ── Filter Bar ── */
.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-period { width: 175px; }
.filter-range { width: 250px; }
.filter-cat { width: 185px; }
.filter-search { flex: 1; min-width: 190px; max-width: 300px; }

/* ── Table & Cells ── */
.table-card { border-radius: 12px !important; overflow: hidden; }
:root:not(.dark) .table-card { border-color: rgba(0, 0, 0, 0.08) !important; }
:root.dark .table-card { border-color: rgba(255, 255, 255, 0.08) !important; }

:deep(.date-cell) {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  white-space: nowrap;
}
:deep(.date-main) { font-weight: 600; font-variant-numeric: tabular-nums; }
:deep(.date-day) { font-size: 11px; opacity: 0.5; }

:deep(.cat-pill), .cat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  font-size: 12px;
  font-weight: 600;
  max-width: 100%;
}

:deep(.cat-pill-text), .cat-pill-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.cat-dot), .cat-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.cat-dot-lg {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

:deep(.desc-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
:deep(.desc-main) {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:deep(.desc-sub) {
  font-size: 11.5px;
  opacity: 0.5;
}

:deep(.amount-cell) {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #dc2626;
  white-space: nowrap;
}
:root.dark :deep(.amount-cell) { color: #f87171; }

:deep(.receipt-code) {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  opacity: 0.8;
}

:deep(.receipt-link), .receipt-link {
  color: #3b82f6;
  text-decoration: none;
  font-size: 12.5px;
  font-weight: 500;
}
:deep(.receipt-link:hover), .receipt-link:hover { text-decoration: underline; }

.table-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px 16px;
  border-top: 1px solid rgba(128, 128, 128, 0.1);
}

.footer-info {
  font-size: 12.5px;
  opacity: 0.7;
}

/* ── Mobile Cards ── */
.exp-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.exp-card {
  border-radius: 12px;
  padding: 14px 16px;
  border: 1px solid rgba(128, 128, 128, 0.14);
  background: rgba(128, 128, 128, 0.02);
}
:root.dark .exp-card {
  background: rgba(255, 255, 255, 0.02);
  border-color: rgba(255, 255, 255, 0.08);
}

.exp-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.exp-card-info { min-width: 0; flex: 1; }

.exp-card-desc {
  font-weight: 700;
  font-size: 14.5px;
  line-height: 1.35;
  word-break: break-word;
}

.exp-card-amount {
  font-weight: 800;
  font-size: 15px;
  white-space: nowrap;
  flex-shrink: 0;
  color: #dc2626;
  font-variant-numeric: tabular-nums;
}
:root.dark .exp-card-amount { color: #f87171; }

.exp-card-meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.exp-meta-item {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  opacity: 0.65;
}

.exp-meta-item svg { flex-shrink: 0; opacity: 0.7; }

.exp-card-actions {
  display: flex;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid rgba(128, 128, 128, 0.08);
}
:root.dark .exp-card-actions { border-top-color: rgba(255, 255, 255, 0.06); }

.mobile-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 2px;
}

.exp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 56px 0;
  opacity: 0.6;
  font-size: 14px;
}

.date-preview {
  margin-top: 4px;
  font-size: 12px;
  opacity: 0.65;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

/* ── Category Modal ── */
.cat-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 260px;
  overflow-y: auto;
}

.cat-empty {
  text-align: center;
  padding: 20px 0;
  opacity: 0.45;
  font-size: 13px;
}

.cat-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  transition: background 0.15s;
}
.cat-item:hover { background: rgba(128, 128, 128, 0.06); }
:root.dark .cat-item:hover { background: rgba(255, 255, 255, 0.04); }

.cat-item-color {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  flex-shrink: 0;
}

.cat-item-info {
  flex: 1;
  min-width: 0;
}

.cat-item-name {
  font-size: 13.5px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cat-item-count {
  font-size: 11.5px;
  opacity: 0.55;
}

.cat-item-actions {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0.75;
  transition: opacity 0.15s;
}
.cat-item:hover .cat-item-actions { opacity: 1; }

.cat-form-divider {
  height: 1px;
  background: rgba(128, 128, 128, 0.12);
  margin: 12px 0;
}
:root.dark .cat-form-divider { background: rgba(255, 255, 255, 0.08); }

.cat-form-title {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
  opacity: 0.7;
}

.cat-form-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.cat-form-name { flex: 1; }
.cat-form-color { width: 88px; flex-shrink: 0; }
.color-native {
  width: 28px;
  height: 28px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 6px;
  padding: 2px;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
}

.color-swatches {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.swatch {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}
.swatch.selected {
  border-color: #ffffff;
  box-shadow: 0 0 0 2px #3b82f6;
}

.cat-form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

/* ── Responsive ── */
@media (max-width: 1023px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .filter-period, .filter-cat, .filter-range, .filter-search {
    width: auto;
    flex: 1 1 160px;
    max-width: none;
  }
}

@media (min-width: 640px) and (max-width: 1023px) {
  .exp-list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }
  .exp-empty, .mobile-pagination { grid-column: 1 / -1; }
}

@media (max-width: 480px) {
  .page-title { font-size: 18px; }
  .kpi-value { font-size: 15.5px; }
  .kpi-card { padding: 11px 12px; }
  .modal-actions { flex-direction: column; }
  .modal-actions .n-button { width: 100%; }
}
</style>
