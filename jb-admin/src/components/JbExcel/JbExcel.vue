<template>
  <div class="jb-excel better_scroll">
    <div
      class="main"
      :class="{ 'render-mode': mode === 'render' }"
      :style="renderContainerStyle"
    >
      <!-- toolbar -->
      <div class="toolbar" v-if="toolbar && mode === 'design'">
        <div class="toolbar-content">
          <!-- undo/redo group -->
          <div class="toolbar-group">
            <button
              class="custom-btn primary"
              :disabled="!undoStack.length"
              @click="undo"
              title="撤销 (Ctrl+Z)"
            >
              <svg class="btn-icon" viewBox="0 0 24 24">
                <path
                  d="M3 7v6h6"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
            <button
              class="custom-btn primary"
              :disabled="!redoStack.length"
              @click="redo"
              title="重做 (Ctrl+Shift+Z)"
            >
              <svg class="btn-icon" viewBox="0 0 24 24">
                <path
                  d="M21 7v6h-6"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  d="M3 17a9 9 0 009-9 9 9 0 006-2.3L21 13"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>

          <!-- action buttons group -->
          <div class="toolbar-group">
            <button class="custom-btn success" @click="makePDF" title="生成PDF">
              <svg class="btn-icon" viewBox="0 0 24 24">
                <path
                  d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                />
                <polyline
                  points="14,2 14,8 20,8"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                />
                <line
                  x1="16"
                  y1="13"
                  x2="8"
                  y2="13"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <line
                  x1="16"
                  y1="17"
                  x2="8"
                  y2="17"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <polyline points="10,9 9,9 8,9" stroke="currentColor" stroke-width="2" />
              </svg>
            </button>
            <button class="custom-btn info" @click="previewRenderMode" title="预览表单">
              <svg class="btn-icon" viewBox="0 0 24 24">
                <path
                  d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                />
              </svg>
            </button>
            <button
              class="custom-btn warning"
              @click="toggleFullscreen"
              :title="isFullscreen ? '退出全屏' : '全屏设计'"
            >
              <svg class="btn-icon" viewBox="0 0 24 24">
                <path
                  v-if="!isFullscreen"
                  d="M8 3H5a2 2 0 00-2 2v3m18 0V5a2 2 0 00-2-2h-3m0 18h3a2 2 0 002-2v-3M3 16v3a2 2 0 002 2h3"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
                <path
                  v-else
                  d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </button>
          </div>

          <!-- orientation group -->
          <div class="toolbar-group">
            <el-select
              size="small"
              style="width: 70px"
              v-model="orientation"
              placeholder="纵向"
            >
              <el-option label="纵向" value="portrait"></el-option>
              <el-option label="横向" value="landscape"></el-option>
            </el-select>
          </div>

          <!-- spacer -->
          <div class="spacer"></div>

          <!-- zoom group -->
          <div class="toolbar-group">
            <span class="toolbar-label">缩放:</span>
            <div style="width: 120px">
              <el-slider
                v-model="tableScale"
                :min="50"
                :max="100"
                :step="1"
                :vertical="false"
                size="small"
              ></el-slider>
            </div>
            <span class="zoom-value">{{ tableScale }}%</span>
          </div>
        </div>
      </div>

      <el-upload
        v-if="mode === 'design'"
        class="excel-upload"
        :show-file-list="false"
        :auto-upload="false"
        accept=".xlsx,.xls"
        :on-change="onExcelFileChange"
      >
        <span class="icon-btn" aria-label="上传Excel">
          <svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M12 16v-8m0 8l-4-4m4 4l4-4"
              stroke="currentColor"
              stroke-width="2"
              fill="none"
              stroke-linecap="round"
            />
            <rect x="4" y="18" width="16" height="2" rx="1" fill="currentColor" />
            <rect
              x="4"
              y="4"
              width="16"
              height="2"
              rx="1"
              fill="currentColor"
              opacity="0.2"
            />
          </svg>
        </span>
      </el-upload>
      <!-- rulers outside toolbar -->
      <div
        v-if="mode === 'design'"
        class="col-ruler"
        ref="colRuler"
        @contextmenu.prevent="onColRulerContext"
        @mousedown="onColRulerContainerMouseDown"
      >
        <div class="col-ruler-container" :style="`width: ${tableWidth * scale}px`">
          <div
            class="col-ruler-item"
            v-for="n in maxCols"
            :key="n"
            @dblclick="editColWidth(n - 1)"
            @mousedown="onColRulerMouseDown(n - 1, $event)"
            @contextmenu.prevent="openRulerMenu('col', n - 1, $event)"
            :style="`width: ${getColRulerWidth(n - 1)}px;`"
            :class="{ preview: previewCols.includes(n - 1) }"
          >
            <!-- drag handles: left controls previous col, right controls current col -->
            <div
              class="ruler-handle-col left"
              @mousedown.stop="onColHandleMouseDown(n - 1, 'left', $event)"
            />
            <div
              class="ruler-handle-col right"
              @mousedown.stop="onColHandleMouseDown(n - 1, 'right', $event)"
            />
            <input
              v-if="editingColRuleIndex === n - 1"
              :id="`colRulerInput_${n - 1}`"
              v-model="editingColRuleWidth"
              size="small"
              class="ruler-input"
              @blur="onColRulerInputBlur"
              autofocus
              @keydown.enter="onColRulerInputEnter"
            />
            <span v-else>{{ formatColIndex(n - 1) }}</span>
          </div>
        </div>
      </div>

      <div
        v-if="mode === 'design'"
        class="row-ruler"
        ref="rowRuler"
        @contextmenu.prevent="onRowRulerContext"
        @mousedown="onRowRulerContainerMouseDown"
      >
        <div
          class="row-ruler-item"
          v-for="n in tBody.length"
          :key="n"
          @dblclick="editRowHeight(n - 1)"
          @mousedown="onRowRulerMouseDown(n - 1, $event)"
          @contextmenu.prevent="openRulerMenu('row', n - 1, $event)"
          :style="`height: ${getRowRulerHeight(n - 1)}px`"
          :class="{ preview: previewRows.includes(n - 1) }"
        >
          <!-- inline display/edit: show input while editing, otherwise show row index (1-based) -->
          <input
            v-if="editingRowRuleIndex === n - 1"
            :id="`rowRulerInput_${n - 1}`"
            v-model="editingRowRuleHeight"
            size="small"
            class="ruler-input"
            @blur="onRowRulerInputBlur"
            autofocus
            @keydown.enter="onRowRulerInputEnter"
          />
          <span v-else>{{ n }}</span>
          <!-- drag handles: top controls previous row, bottom controls current row -->
          <div
            class="ruler-handle-row top"
            @mousedown.stop="onRowHandleMouseDown(n - 1, 'top', $event)"
          />
          <div
            class="ruler-handle-row bottom"
            @mousedown.stop="onRowHandleMouseDown(n - 1, 'bottom', $event)"
          />
        </div>
        <div
          class="row-ruler-item"
          style="
            height: 30px;
            background-color: transparent;
            border: none;
            border-top: 1px solid #e8e8e8;
          "
        ></div>
      </div>

      <!-- scrollable table container -->
      <div class="table" id="table-container">
        <div class="table-canvas" :style="`transform: scale(${scale})`">
          <table
            id="table"
            :data-cols-width="colsWidth.join(',')"
            :style="[tableCssVars, { width: tableWidth + 'px' }]"
            @mouseleave="mode === 'design' && onMouseLeave()"
            @mousedown="mode === 'design' && onTableMouseDown($event)"
            @mousemove="mode === 'design' && onTableMouseMove($event)"
            @mouseup="mode === 'design' && onTableMouseUp($event)"
            @dblclick="mode === 'design' && onTableDoubleClick($event)"
          >
            <colgroup>
              <!-- 根据模式决定列宽计算方式 -->
              <col
                v-for="(w, i) in colsWidth"
                :key="i"
                :style="
                  mode === 'design'
                    ? { width: w * 5 + 'px' }
                    : { width: columnPercentages[i] }
                "
              />
            </colgroup>
            <tbody>
              <tr
                v-for="(row, index) in tBody"
                :key="index"
                :data-height="row[0].height * 0.75"
              >
                <Cell
                  v-for="(col, colIndex) in row"
                  v-show="col.cols && col.rows"
                  :key="colIndex"
                  :ref="`row-${index}-col-${colIndex}`"
                  :col="col"
                  :rowIndex="index"
                  :colIndex="colIndex"
                  :selected="isCellSelected(index, colIndex)"
                  :preview="isPreviewCell(index, colIndex)"
                  :cellClass="{
                    [col.class || '']: !!col.class,
                    selected: isCellSelected(index, colIndex),
                    preview: isPreviewCell(index, colIndex),
                    [`align-${col.attributes.align}`]: !!col.attributes.align,
                    [`valign-${col.attributes.valign}`]: !!col.attributes.valign,
                  }"
                  :cellStyle="[
                    {
                      color: col.attributes.color,
                      fontWeight: col.attributes.fontWeight,
                      backgroundColor: col.attributes.bgColor || col.attributes.bgcolor,
                      fontSize: col.attributes.fontSize * 1.1 + 'px',
                      height:
                        col.rows === 1
                          ? `var(--row-h-${index})`
                          : `${col.displayHeight}px`,
                      'word-break': 'break-all',
                      'white-space': 'pre-line',
                      'font-style':
                        col.attributes.fontStyle === 'italic' ? 'italic' : 'normal',
                      'text-decoration':
                        col.attributes.textDecoration === 'underline'
                          ? 'underline'
                          : 'none',
                    },
                    borderStyles(col.attributes),
                  ]"
                  :publicUrl="publicUrl"
                  :formatFieldId="formatFieldId"
                  :cellFormFlexStyle="cellFormFlexStyle"
                  :choiceGroupStyle="choiceGroupStyle"
                  :mode="mode"
                  :formData="state.formData"
                  :formField="col.attributes.id"
                  :fields="fields"
                  @contextmenu="(e) => openCellMenu(index, colIndex, e)"
                  @cell-content-change="onCellContentChange"
                  @update:formData="onFormDataUpdate"
                />
              </tr>
              <!-- <tr style="text-align: center" data-b-a-s="none">
                                <td v-for="i in maxCols" :key="i" class="cell_placeholder"
                                    style="border-color: #f0f2f5; background-color: #f0f2f5" :style="`width: ${colsWidth[i - 1] * 5
                                        }px; height: 30px; border-top: 1px solid #000`"></td>
                            </tr> -->
            </tbody>
          </table>
          <!-- Selection rectangle -->
          <div
            v-if="selectionRect.visible"
            class="selection-rect"
            :style="selectionRectStyle"
          ></div>
        </div>
      </div>
      <!-- Ruler context menu -->
      <div
        v-if="rulerMenu.visible"
        class="ruler-menu"
        :style="{ left: rulerMenu.x + 'px', top: rulerMenu.y + 'px' }"
        @mouseleave="clearPreview()"
      >
        <template v-if="rulerMenu.type === 'row'">
          <div class="menu-item" @click="onRulerAction('row', 'insertBefore')">
            在上方插入一行
          </div>
          <div class="menu-item" @click="onRulerAction('row', 'insertAfter')">
            在下方插入一行
          </div>
          <div class="menu-item" @click="onRulerAction('row', 'insertBeforeN')">
            批量在上方插入N行
          </div>
          <div class="menu-item" @click="onRulerAction('row', 'insertAfterN')">
            批量在下方插入N行
          </div>
          <div class="menu-item danger" @click="onRulerAction('row', 'delete')">
            删除该行
          </div>
          <div class="menu-item" @click="onRulerAction('row', 'append')">追加空白行</div>
        </template>
        <template v-else-if="rulerMenu.type === 'col'">
          <div class="menu-item" @click="onRulerAction('col', 'insertBefore')">
            在左侧插入一列
          </div>
          <div class="menu-item" @click="onRulerAction('col', 'insertAfter')">
            在右侧插入一列
          </div>
          <div class="menu-item" @click="onRulerAction('col', 'insertBeforeN')">
            批量在左侧插入N列
          </div>
          <div class="menu-item" @click="onRulerAction('col', 'insertAfterN')">
            批量在右侧插入N列
          </div>
          <div class="menu-item danger" @click="onRulerAction('col', 'delete')">
            删除该列
          </div>
          <div class="menu-item" @click="onRulerAction('col', 'append')">追加空白列</div>
        </template>
        <template v-else-if="rulerMenu.type === 'cell'">
          <div class="menu-item" @click="onRulerAction('cell', 'clear')">清除内容</div>
          <div
            class="menu-item"
            :class="{ disabled: selectedCells.length <= 1 }"
            @click="selectedCells.length > 1 && onRulerAction('cell', 'merge')"
          >
            合并单元格
          </div>
          <div
            class="menu-item"
            :class="{
              disabled: !(
                selectedCells.length === 1 &&
                tBody[selectedCells[0].row][selectedCells[0].col] &&
                (tBody[selectedCells[0].row][selectedCells[0].col].cols > 1 ||
                  tBody[selectedCells[0].row][selectedCells[0].col].rows > 1)
              ),
            }"
            @click="onRulerAction('cell', 'split')"
          >
            拆分单元格
          </div>
          <div class="menu-sep"></div>
          <div
            class="menu-item"
            :class="{ disabled: !menuComputed.canAlignWidth }"
            @mouseenter="onCellMenuHover('alignWidth')"
            @mouseleave="clearPreview()"
            @click="menuComputed.canAlignWidth && onRulerAction('cell', 'alignWidthMax')"
          >
            宽度对齐到最宽（{{ menuComputed.wMax }}px，{{ menuComputed.colsCount }}列）
          </div>
          <div
            class="menu-item"
            :class="{ disabled: !menuComputed.canAlignWidth }"
            @mouseenter="onCellMenuHover('alignWidth')"
            @mouseleave="clearPreview()"
            @click="menuComputed.canAlignWidth && onRulerAction('cell', 'alignWidthMin')"
          >
            宽度对齐到最窄（{{ menuComputed.wMin }}px，{{ menuComputed.colsCount }}列）
          </div>
          <div
            class="menu-item"
            :class="{ disabled: !menuComputed.canAlignHeight }"
            @mouseenter="onCellMenuHover('alignHeight')"
            @mouseleave="clearPreview()"
            @click="
              menuComputed.canAlignHeight && onRulerAction('cell', 'alignHeightMax')
            "
          >
            高度对齐到最高（{{ menuComputed.hMax }}px，{{ menuComputed.rowsCount }}行）
          </div>
          <div
            class="menu-item"
            :class="{ disabled: !menuComputed.canAlignHeight }"
            @mouseenter="onCellMenuHover('alignHeight')"
            @mouseleave="clearPreview()"
            @click="
              menuComputed.canAlignHeight && onRulerAction('cell', 'alignHeightMin')
            "
          >
            高度对齐到最低（{{ menuComputed.hMin }}px，{{ menuComputed.rowsCount }}行）
          </div>
          <div class="menu-sep"></div>
          <div class="menu-item" @click="onRulerAction('cell', 'copySettings')">
            复制单元格设置 <span class="shortcut-hint">(Ctrl+C)</span>
          </div>
          <div
            class="menu-item"
            :class="{ disabled: !state.copiedCellAttributes }"
            @click="state.copiedCellAttributes && onRulerAction('cell', 'pasteSettings')"
          >
            粘贴单元格设置 <span class="shortcut-hint">(Ctrl+V)</span>
          </div>
        </template>
      </div>
    </div>
    <!-- side option -->
    <div v-if="mode === 'design'" class="card side better_scroll">
      <div class="side-title mb-10" v-if="selectedCells.length === 1">
        当前选择
        <strong
          >{{ formatColIndex(selectedCells[0].col)
          }}{{ selectedCells[0].row + 1 }}</strong
        >
      </div>
      <div class="side-title mb-10" v-else>
        已选中 {{ selectedCells.length }} 单元格
        <div style="font-size: 12px; color: #909399; margin-top: 4px">
          批量修改时仅应用样式，不改变类型与内容
        </div>
      </div>
      <div class="mb-20">
        <div class="mr-10">
          宽
          <el-input-number
            style="width: 120px"
            v-model="cellWidth"
            size="small"
            label="宽"
            :min="0"
            :step="1"
            :controls="true"
            controls-position="right"
            :disabled="selectedCells.length !== 1"
            @change="changeCellWidth"
          >
          </el-input-number>
        </div>
        <div class="mt-10">
          高
          <el-input-number
            style="width: 120px"
            v-model="cellHeight"
            size="small"
            label="高"
            :min="0"
            :step="1"
            :controls="true"
            controls-position="right"
            :disabled="selectedCells.length !== 1"
            @change="changeCellHeight"
          >
          </el-input-number>
        </div>
      </div>
      <div>
        <el-button
          type="primary"
          size="small"
          :disabled="selectedCells.length <= 1"
          @click="mergeCells"
          >合并(Ctrl+M)</el-button
        >
        <el-button
          type="primary"
          size="small"
          :disabled="
            selectedCells.length !== 1 ||
            !selectedCell ||
            (selectedCell.cols === 1 && selectedCell.rows === 1)
          "
          @click="splitCell()"
          >拆分(Ctrl+M)</el-button
        >
      </div>
      <el-divider>基础属性</el-divider>
      <el-popover
        placement="top-start"
        trigger="click"
        width="300"
        v-if="cellAttributes.type === 'formula'"
      >
        <div style="font-size: 12px">
          公式支持加(+)、减(-)、乘(*)、除(/)、次方(^)、根号(sqrt(x))、括号、三角函数、常量、单元格引用
          <br />如：A1+B1*C1^2+sin(pi/2)+pi+sum(A1:A10)
          <br />单元格引用：A1、A1:B2、A1:B2,C1:D2
          <br />三角函数：sin(pi/2)、cos(pi/2)、tan(pi/2)、asin(pi/2)、acos(pi/2)、atan(pi/2)
          <br />常量：pi、e <br />注意：单元格引用和函数不能嵌套使用
        </div>
        <template #reference>
          <el-button size="small" type="text">
            <span class="icon-btn" aria-hidden="true" style="margin-right: 4px">
              <svg class="svg-icon" viewBox="0 0 24 24">
                <circle
                  cx="12"
                  cy="12"
                  r="10"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                />
                <path
                  d="M9.5 9a2.5 2.5 0 1 1 4.3 1.7c-.6.6-1.3 1-1.8 1.6-.5.6-.7 1.1-.7 2"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
                <circle cx="12" cy="17" r="1" fill="currentColor" />
              </svg>
            </span>
            公式说明
          </el-button>
        </template>
      </el-popover>
      <el-form
        :model="cellAttributes"
        ref="cellAttributesForm"
        label-width="80px"
        :inline="false"
        size="small"
        label-position="top"
        :disabled="!selectedCells.length"
      >
        <el-form-item label="填充文本" v-if="cellAttributes.type === 'text'">
          <el-input
            :disabled="selectedCells.length > 1"
            v-model="cellAttributes.text"
            @input="debounceChangeCellAttributes()"
            type="textarea"
            id="cellInput"
          ></el-input>
        </el-form-item>
        <el-form-item label="填充图片" v-if="cellAttributes.type === 'image'">
          <JbUpload
            v-model="cellAttributes.text"
            :isImg="true"
            @change="onCellAttributesChange"
            :width="100"
          >
          </JbUpload>
        </el-form-item>
        <el-form-item v-if="cellAttributes.type === 'formula'">
          <template #label>公式 (e.g. A1+B1)</template>
          <el-input
            :disabled="selectedCells.length > 1"
            v-model="cellAttributes.formula"
            placeholder="A1+B1"
            @input="debounceChangeCellAttributes()"
            class="expression-input"
          >
            <template #prepend>
              <div style="padding: 0" v-if="selectedCells.length">
                {{ formatColIndex(selectedCells[0].col) }}{{ selectedCells[0].row + 1 }}=
              </div>
              <div style="padding: 0" v-else>f(x)=</div>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item label="字段id">
          <el-select
            :disabled="selectedCells.length > 1"
            v-model="cellAttributes.id"
            placeholder="选择表格定义字段或输入自定义ID"
            clearable
            filterable
            allow-create
            default-first-option
            style="width: 100%"
            @change="onCellAttributesChange"
          >
            <el-option
              v-for="field in state.fields"
              :key="field.id"
              :label="field.name"
              :value="field.id"
            >
              <div class="flex">
                <div>{{ field.name }} ({{ field.id }})</div>
                <div class="text-gray-500 text-xs">{{ field.type }}</div>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="字段类型">
          <el-select
            :disabled="selectedCells.length > 1"
            v-model="cellAttributes.type"
            style="width: 100%"
            placeholder="默认为文本类型"
            @change="onCellTypeChanged"
          >
            <el-option
              v-for="item in cellTypes"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            >
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item v-if="isFormCellType(cellAttributes.type)" label="权限组">
          <el-select
            v-model="cellAttributes.permissionGroup"
            style="width: 100%"
            placeholder="选择权限组"
            multiple
            clearable
            filterable
            :disabled="selectedCells.length > 1"
            @change="onCellAttributesChange"
          >
            <el-option
              v-for="group in permissionGroups"
              :key="group._id"
              :label="group.title"
              :value="group._id"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          v-if="
            ['input', 'select', 'date', 'datetime', 'signdate', 'signatureDate'].includes(
              cellAttributes.type
            )
          "
          label="占位提示"
        >
          <el-input
            v-model="cellAttributes.placeholder"
            placeholder="请输入占位提示"
            :disabled="selectedCells.length > 1"
            @input="debounceChangeCellAttributes()"
          />
        </el-form-item>
        <el-form-item
          v-if="
            ['checkbox', 'radio', 'select', 'ngok_radio'].includes(cellAttributes.type)
          "
          label="选项"
        >
          <OptionsInput
            v-model="cellAttributes.options"
            v-model:apiSource="cellAttributes.optionsApiSource"
            v-model:apiParser="cellAttributes.optionsApiParser"
            v-model:optionsSource="cellAttributes.optionsSource"
            :form-type="cellAttributes.type"
            @change="onCellAttributesChange"
            @options-change="onOptionsChange"
          />
        </el-form-item>
      </el-form>
      <el-divider>样式</el-divider>
      <el-form
        :inline="false"
        size="small"
        label-position="top"
        :disabled="!selectedCells.length"
      >
        <el-form-item label="水平">
          <el-radio-group v-model="cellAttributes.align" @change="onCellAttributesChange">
            <el-radio-button label="left">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="3" y="6" width="14" height="2" fill="currentColor" />
                  <rect x="3" y="11" width="18" height="2" fill="currentColor" />
                  <rect x="3" y="16" width="12" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
            <el-radio-button label="center">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="5" y="6" width="14" height="2" fill="currentColor" />
                  <rect x="3" y="11" width="18" height="2" fill="currentColor" />
                  <rect x="6" y="16" width="12" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
            <el-radio-button label="right">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="7" y="6" width="14" height="2" fill="currentColor" />
                  <rect x="3" y="11" width="18" height="2" fill="currentColor" />
                  <rect x="9" y="16" width="12" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="垂直">
          <el-radio-group
            v-model="cellAttributes.valign"
            @change="onCellAttributesChange"
          >
            <el-radio-button label="top">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="6" y="3" width="12" height="2" fill="currentColor" />
                  <rect x="4" y="7" width="16" height="2" fill="currentColor" />
                  <rect x="8" y="12" width="8" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
            <el-radio-button label="middle">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="4" y="5" width="16" height="2" fill="currentColor" />
                  <rect x="6" y="11" width="12" height="2" fill="currentColor" />
                  <rect x="4" y="17" width="16" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
            <el-radio-button label="bottom">
              <span class="icon-btn" aria-hidden="true">
                <svg class="svg-icon" viewBox="0 0 24 24">
                  <rect x="8" y="10" width="8" height="2" fill="currentColor" />
                  <rect x="4" y="15" width="16" height="2" fill="currentColor" />
                  <rect x="6" y="19" width="12" height="2" fill="currentColor" />
                </svg>
              </span>
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="背景色">
          <el-color-picker
            v-model="cellAttributes.bgColor"
            @change="onCellAttributesChange"
          ></el-color-picker>
        </el-form-item>
        <el-form-item label="字重">
          <el-radio-group
            v-model="cellAttributes.fontWeight"
            @change="onCellAttributesChange"
          >
            <el-radio-button label="normal">正常</el-radio-button>
            <el-radio-button label="bold">加粗</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="字号">
          <el-select
            v-model="cellAttributes.fontSize"
            style="width: 100%"
            placeholder="默认12px"
            @change="onCellAttributesChange"
          >
            <el-option
              v-for="item in fontSizes"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            >
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="字体颜色">
          <el-color-picker
            v-model="cellAttributes.color"
            size="small"
            @change="onCellAttributesChange"
          ></el-color-picker>
        </el-form-item>
        <el-form-item label="边框">
          <div class="flex">
            <!-- <el-color-picker
              v-model="cellAttributes.borderColor"
              size="small"
              @change="onCellAttributesChange"
            ></el-color-picker> -->
            <el-radio-group
              v-model="cellAttributes.border"
              @change="onCellAttributesChange"
            >
              <el-radio-button label="none">无</el-radio-button>
              <el-radio-button label="thin">细</el-radio-button>
              <el-radio-button label="medium">中</el-radio-button>
              <el-radio-button label="thick">粗</el-radio-button>
            </el-radio-group>
          </div>
        </el-form-item>
        <el-form-item label="边框细节">
          <!-- 上 -->
          <el-checkbox v-model="cellAttributes.borderTop" @change="onCellAttributesChange"
            >上</el-checkbox
          >
          <!-- 下 -->
          <el-checkbox
            v-model="cellAttributes.borderBottom"
            @change="onCellAttributesChange"
            >下</el-checkbox
          >
          <!-- 左 -->
          <el-checkbox
            v-model="cellAttributes.borderLeft"
            @change="onCellAttributesChange"
            >左</el-checkbox
          >
          <!-- 右 -->
          <el-checkbox
            v-model="cellAttributes.borderRight"
            @change="onCellAttributesChange"
            >右</el-checkbox
          >
        </el-form-item>
      </el-form>
    </div>
  </div>

  <!-- 渲染模式预览模态框 -->
  <el-dialog
    v-model="previewDialogVisible"
    title="表单预览"
    width="100%"
    :before-close="closePreview"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    fullscreen
    :modal-class="'preview-dialog'"
  >
    <div class="preview-container">
      <!-- 表单预览区域 -->
      <JbExcel
        mode="render"
        :model-value="state.tBody"
        :dict-prop="state.dict"
        :orientation-prop="state.orientation"
        :data="previewFormData"
        :form="previewFormConfig"
        :fields="state.fields"
        @update:data="onPreviewDataUpdate"
      />
    </div>
    <template #footer>
      <el-button @click="closePreview">关闭</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
// 内容变化时刷新行高，保证ruler同步
function onCellContentChange() {
  console.log("onCellContentChange");
  calcRowsHeight();
}
import Cell from "./Cell/Cell.vue";
// eslint-disable-next-line no-continue
import {
  reactive,
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
  getCurrentInstance,
  toRefs,
} from "vue";
import hotkeys from "hotkeys-js";
import JbUpload from "@/components/JbUpload/JbUpload.vue";
import OptionsInput from "./OptionsInput/OptionsInput.vue";
import ExcelJS from "exceljs";
import { ElMessage, ElLoading } from "element-plus";
import request from "@/plugin/request";

const baseUrl = import.meta.env.VITE_APP_BASE_STATIC || "http://192.168.43.210:8082/";

defineOptions({ name: "JbExcel" });

// props & emits
const props = defineProps({
  toolbar: { type: Boolean, default: true },
  modelValue: { type: Array, default: null },
  dictProp: { type: Array, default: () => [] },
  orientationProp: { type: String, default: "portrait" },
  publicUrl: { type: String, default: "" },
  mode: { type: String, default: "design" }, // 'design' or 'render'
  form: { type: Object, default: null },
  data: { type: Object, default: () => ({}) },
  fields: { type: Array, default: () => [] }, // 字段列表，用于表单设计
  permissionGroups: { type: Array, default: () => [] }, // 权限组列表
  width: { type: [String, Number], default: null }, // 自定义宽度，用于渲染模式
});
const emit = defineEmits(["update:modelValue", "update:data", "update:fields"]);

// instance (for refs access; avoid globalProperties like $http/$message/$loading here)
const { proxy } = getCurrentInstance();

// template refs
const rowRuler = ref();
const colRuler = ref();
// fast selection lookup to avoid scanning arrays/DOM
const selectionSet = ref(new Set());

function rebuildSelectionSet() {
  const s = new Set();
  try {
    (state.selectedCells || []).forEach((c) => {
      if (c && c.row >= 0 && c.col >= 0) s.add(`${c.row}-${c.col}`);
    });
  } catch (_) {
    // do nothing
  }
  selectionSet.value = s;
}

// state
const state = reactive({
  orientation: "portrait",
  dict: [],
  fields: [], // 字段列表，用于表单设计
  tableScale: 100,
  cellWidth: 0,
  cellHeight: 0,
  colsWidth: [],
  rowsHeight: [],
  editingRowRuleIndex: -1,
  editingRowRuleHeight: 0,
  editingColRuleIndex: -1,
  editingColRuleWidth: 0,
  moveId: null,
  hoverOnCell: null,
  selectedCell: null,
  selectedCells: [],
  selecting: false,
  selectionRect: {
    visible: false,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    startRow: -1,
    startCol: -1,
    endRow: -1,
    endCol: -1,
  },
  tBody: [],
  formData: {}, // 本地表单数据副本，避免直接修改 props.data
  rowItems: [
    { title: "删除此行", command: "delete" },
    { title: "向后新增行", command: "addAfter" },
    { title: "添加空白行", command: "add" },
  ],
  defaultCellAttributes: {
    id: "",
    text: "",
    type: "text",
    placeholder: "",
    permissionGroup: [], // 改为数组支持多选
    optionsSource: "manual",
    align: "left",
    valign: "middle",
    fontWeight: "normal",
    fontSize: "12",
    bgColor: "#ffffff",
    color: "#000000",
    borderColor: "#000000",
    border: "thin",
    fontStyle: "normal",
    textDecoration: "none",
    borderTop: true,
    borderBottom: true,
    borderLeft: true,
    borderRight: true,
  },
  // keep a stable object reference for the right panel form model
  cellAttributes: {
    id: "",
    text: "",
    formula: "",
    type: "text",
    placeholder: "",
    permissionGroup: [], // 改为数组支持多选
    options: [],
    optionsApiSource: "",
    optionsApiParser: "",
    optionsSource: "manual",
    align: "left",
    valign: "middle",
    fontWeight: "normal",
    fontSize: "12",
    bgColor: "#ffffff",
    color: "#000000",
    borderColor: "#000000",
    border: "thin",
    fontStyle: "normal",
    textDecoration: "none",
    borderTop: true,
    borderBottom: true,
    borderLeft: true,
    borderRight: true,
  },
  cellTypes: [
    { label: "输入框", value: "input" },
    { label: "文本", value: "text" },
    { label: "数字", value: "number" },
    { label: "日期", value: "date" },
    { label: "日期时间", value: "datetime" },
    { label: "多选", value: "checkbox" },
    { label: "单选", value: "radio" },
    { label: "NG/OK选择", value: "ngok_radio" },
    { label: "下拉", value: "select" },
    { label: "图片", value: "image" },
    { label: "公式", value: "formula" },
    { label: "签名", value: "signature" },
    { label: "签名日期", value: "signatureDate" },
    { label: "签名日期", value: "signdate" },
    { label: "文件编号", value: "fileId" },
  ],
  fontSizes: [
    { label: "8px", value: "8" },
    { label: "9px", value: "9" },
    { label: "10px", value: "10" },
    { label: "11px", value: "11" },
    { label: "12px", value: "12" },
    { label: "14px", value: "14" },
    { label: "16px", value: "16" },
    { label: "18px", value: "18" },
    { label: "20px", value: "20" },
    { label: "22px", value: "22" },
    { label: "24px", value: "24" },
    { label: "26px", value: "26" },
    { label: "28px", value: "28" },
    { label: "36px", value: "36" },
    { label: "48px", value: "48" },
    { label: "72px", value: "72" },
  ],
  isUndoOrRedo: false,
  redoStack: [],
  undoStack: [],
  downloading: false,
  tableContainerScrollLeft: 0,
  tableContainerScrollTop: 0,
  rulerMenu: { visible: false, type: "", index: -1, x: 0, y: 0 },
  rulerDragging: { type: "", index: -1, startClient: 0, startValue: 0 },
  rulerSelecting: { type: "", anchor: -1, current: -1 },
  // UI preview state for align actions
  previewRows: [],
  previewCols: [],
  menuComputed: { wMax: 0, wMin: 0, hMax: 0, hMin: 0 },
  // options editor UI state
  optionsUi: { labelOnly: false },
  newOptionFocusKey: "",
  // copied cell attributes for copy/paste functionality
  copiedCellAttributes: null,
});

// 预览相关状态
const previewDialogVisible = ref(false);
const previewFormData = ref({});
const previewFormConfig = ref(null);

// 全屏相关状态
const isFullscreen = ref(false); // 数据预览相关计算属性和方法

// expose to template via toRefs; internal logic should use state.*
const {
  selectedCell,
  selectedCells,
  tBody,
  colsWidth,
  cellAttributes,
  cellTypes,
  fontSizes,
  orientation,
  tableScale,
  cellWidth,
  cellHeight,
  redoStack,
  undoStack,
  rulerMenu,
  editingRowRuleIndex,
  editingRowRuleHeight,
  editingColRuleIndex,
  editingColRuleWidth,
  previewRows,
  previewCols,
  menuComputed,
  selectionRect,
} = toRefs(state);

// computed
const maxCols = computed(() => {
  if (state.tBody.length === 0) return 24;
  return state.tBody[0].length;
});
const tableWidth = computed(() => {
  let width = 0;
  for (let i = 0; i < maxCols.value; i += 1) {
    if (state.colsWidth[i]) width += Number(state.colsWidth[i] * 5);
  }
  return width;
});
const scale = computed(() => state.tableScale / 100);
const addColumnTop = computed(() => {
  const fixedMargin = 600;
  const value = fixedMargin - state.tableContainerScrollTop;
  return `calc(100vh - ${value}px)`;
});

// CSS variables for row/column sizes to minimize per-cell inline style churn
const tableCssVars = computed(() => {
  const parts = [];
  try {
    const cw = state.colsWidth || [];
    for (let i = 0; i < cw.length; i += 1)
      parts.push(`--col-w-${i}: ${Math.max(1, cw[i] || 10) * 5}px`);
    const rh = state.rowsHeight || [];
    for (let r = 0; r < rh.length; r += 1)
      parts.push(`--row-h-${r}: ${Math.max(10, rh[r] || 30)}px`);
  } catch (_) {
    /* noop */
  }
  return [...parts].join(";");
});

// 计算每列的百分比宽度（用于渲染模式的自适应）
const columnPercentages = computed(() => {
  if (props.mode !== "render" || !state.colsWidth || state.colsWidth.length === 0) {
    return [];
  }

  const totalWidth = state.colsWidth.reduce((sum, width) => sum + (width || 10), 0);
  return state.colsWidth.map((width) => {
    const percentage = ((width || 10) / totalWidth) * 100;
    return `${percentage}%`;
  });
});

// 计算渲染模式下的容器样式
const renderContainerStyle = computed(() => {
  if (props.mode !== "render") return {};

  const style = {
    width: "100%",
    maxWidth: "none",
  };

  if (props.width) {
    style.maxWidth = typeof props.width === "number" ? `${props.width}px` : props.width;
  }

  return style;
});

// Selection rectangle style
const selectionRectStyle = computed(() => {
  const rect = state.selectionRect;
  if (!rect.visible) return {};

  const left = Math.min(rect.startX, rect.endX);
  const top = Math.min(rect.startY, rect.endY);
  const width = Math.abs(rect.endX - rect.startX);
  const height = Math.abs(rect.endY - rect.startY);

  return {
    position: "absolute",
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
    border: "2px solid #409eff",
    backgroundColor: "rgba(64, 158, 255, 0.1)",
    pointerEvents: "none",
    zIndex: 10,
  };
});

// methods (ported)
function recordEditing(lastState = null) {
  // console.log('recordEditing');
  let stateSnap;
  try {
    // structuredClone is faster and handles complex types when supported
    // eslint-disable-next-line no-undef
    stateSnap =
      typeof structuredClone === "function"
        ? structuredClone(lastState || state.tBody)
        : JSON.parse(JSON.stringify(lastState || state.tBody));
  } catch (_) {
    stateSnap = JSON.parse(JSON.stringify(lastState || state.tBody));
  }
  const lastUndoState = undoStack[undoStack.value.length - 1];
  if (JSON.stringify(stateSnap) !== JSON.stringify(lastUndoState)) {
    state.undoStack.push(stateSnap);
    state.redoStack = [];
  }
}

// compute per-side border styles honoring weight/color and side toggles
function borderStyles(attrs = {}) {
  try {
    const weightMap = { none: "0", thin: "1px", medium: "2px", thick: "3px" };
    const w = weightMap[attrs.border] || "1px";
    const color = attrs.borderColor || "#000000";
    const on = (v) => (v === undefined ? true : !!v); // default to true when undefined
    return {
      borderTop:
        on(attrs.borderTop) && attrs.border !== "none" ? `${w} solid ${color}` : "none",
      borderRight:
        on(attrs.borderRight) && attrs.border !== "none" ? `${w} solid ${color}` : "none",
      borderBottom:
        on(attrs.borderBottom) && attrs.border !== "none"
          ? `${w} solid ${color}`
          : "none",
      borderLeft:
        on(attrs.borderLeft) && attrs.border !== "none" ? `${w} solid ${color}` : "none",
    };
  } catch (_) {
    return {};
  }
}

function formatFieldId(idVal) {
  if (!idVal) return "";
  const item = (state.dict || []).find((e) => e.value === idVal);
  if (!item) return "";
  return item.label || idVal;
}

function getCellWidth(colIndex) {
  if (state.colsWidth[colIndex]) return state.colsWidth[colIndex] * 5;
  return 50;
}
function getCellHeight(rowIndex) {
  return state.rowsHeight[rowIndex] || 30;
}
function getColRulerWidth(colIndex) {
  return getCellWidth(colIndex) * scale.value;
}
function getRowRulerHeight(rowIndex) {
  return getCellHeight(rowIndex) * scale.value;
}

function computeMenuMetrics() {
  // compute min/max for widths/heights among selected rows/cols
  const cols = Array.from(new Set((state.selectedCells || []).map((c) => c.col)));
  const rows = Array.from(new Set((state.selectedCells || []).map((c) => c.row)));
  const wList = cols.map((c) => (state.colsWidth[c] || 10) * 5);
  const hList = rows.map((r) => state.rowsHeight[r] || 30);
  state.menuComputed = {
    wMax: wList.length ? Math.max(...wList) : 0,
    wMin: wList.length ? Math.min(...wList) : 0,
    hMax: hList.length ? Math.max(...hList) : 0,
    hMin: hList.length ? Math.min(...hList) : 0,
    colsCount: cols.length,
    rowsCount: rows.length,
    canAlignWidth: cols.length > 1,
    canAlignHeight: rows.length > 1,
  };
}
function onCellMenuHover(kind) {
  // preview which rows/cols will be affected
  const cols = Array.from(new Set((state.selectedCells || []).map((c) => c.col)));
  const rows = Array.from(new Set((state.selectedCells || []).map((c) => c.row)));
  if (kind === "alignWidth") {
    state.previewCols = cols;
    state.previewRows = [];
  } else if (kind === "alignHeight") {
    state.previewRows = rows;
    state.previewCols = [];
  }
}
function clearPreview() {
  state.previewRows = [];
  state.previewCols = [];
}
function isPreviewCell(r, c) {
  return state.previewRows.includes(r) || state.previewCols.includes(c);
}

function cellDisplayWidth(rowIndex, colIndex, table) {
  // 合并单元格宽度为所跨列的width之和，单列直接取width
  const tbl = table || state.tBody;
  try {
    const cell = tbl[rowIndex][colIndex];
    const { cols } = cell;
    let width = 0;
    for (let i = 0; i < cols; i += 1) {
      width += tbl[rowIndex][colIndex + i].width * 1;
    }
    return width;
  } catch (_) {
    /* ignore */
  }
  return 50;
}
function cellDisplayHeight(rowIndex, colIndex, table) {
  // 合并单元格高度为所跨行的height之和，单行直接取height
  const tbl = table || state.tBody;
  try {
    const cell = tbl[rowIndex][colIndex];
    const { rows } = cell;
    let height = 0;
    for (let i = 0; i < rows; i += 1) {
      height += tbl[rowIndex + i][colIndex].height * 1;
    }
    return height;
  } catch (error) {
    /* noop */
  }
  return 30;
}
function calcCellsSize(table) {
  // 先计算所有cell的width/height（已由ruler/属性决定），再统一计算displayWidth/displayHeight
  table.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      cell.displayWidth = cellDisplayWidth(rowIndex, colIndex, table);
      cell.displayHeight = cellDisplayHeight(rowIndex, colIndex, table);
    });
  });
  return table;
}

// After structural changes, recompute display sizes and sync rulers
let sizesRecalcScheduled = false;
function recalcAllSizes() {
  if (sizesRecalcScheduled) return;
  sizesRecalcScheduled = true;
  requestAnimationFrame(() => {
    sizesRecalcScheduled = false;
    try {
      const cols = state.tBody?.[0]?.length || 0;
      // derive colsWidth from the first non-hidden cell in each column
      const newColsWidth = new Array(cols).fill(10).map((_, c) => {
        let w = 0;
        for (let r = 0; r < state.tBody.length; r += 1) {
          const cell = state.tBody[r]?.[c];
          if (cell && cell.rows >= 1) {
            w = cell.width || 50;
            break;
          }
        }
        if (!w) w = (state.colsWidth[c] || 10) * 5;
        return Math.max(1, Math.round(w / 5));
      });
      state.colsWidth = newColsWidth;
      // enforce per-column base width for every cell so merged computations are correct
      state.tBody.forEach((row) => {
        row.forEach((cell, c) => {
          if (cell) cell.width = (state.colsWidth[c] || 10) * 5;
        });
      });
      // derive row heights
      const newRowsHeight = new Array(state.tBody.length).fill(30).map((_, r) => {
        let h = 0;
        const row = state.tBody[r] || [];
        for (let c = 0; c < row.length; c += 1) {
          const cell = row[c];
          if (cell && cell.rows >= 1) {
            h = cell.height || 30;
            break;
          }
        }
        return Math.max(10, Math.round(h));
      });
      state.rowsHeight = newRowsHeight;
      // normalize each cell's base height to its row height
      state.tBody.forEach((row, r) => {
        row.forEach((cell) => {
          if (cell) cell.height = state.rowsHeight[r];
        });
      });
      // recompute display sizes after base normalization
      state.tBody = calcCellsSize(state.tBody);
    } catch (_) {
      /* noop */
    }
    // After normalizing base sizes, read DOM to adjust row heights for wrapped content
    nextTick(() => {
      calcRowsHeight();
    });
  });
}

function applyCellAttributes() {
  // schema with all known keys so v-models always bind to existing props
  const schema = {
    id: "",
    text: "",
    formula: "",
    type: "text",
    placeholder: "",
    permissionGroup: [], // 添加权限组字段到schema
    align: "left",
    valign: "middle",
    fontWeight: "normal",
    fontSize: "12",
    bgColor: "#ffffff",
    color: "#000000",
    borderColor: "#000000",
    border: "thin",
    fontStyle: "normal",
    textDecoration: "none",
    borderTop: true,
    borderBottom: true,
    borderLeft: true,
    borderRight: true,
    options: [],
    optionsApiSource: "",
    optionsApiParser: "",
    optionsSource: "manual",
  };
  // mutate target object in-place without deleting keys
  const assignInPlace = (target, src) => {
    Object.keys(schema).forEach((k) => {
      target[k] =
        src && Object.prototype.hasOwnProperty.call(src, k) ? src[k] : schema[k];
    });
  };
  if (state.selectedCells.length === 1) {
    const { row, col } = state.selectedCells[0];
    const src = JSON.parse(JSON.stringify(state.tBody[row][col].attributes || {}));
    if (src && src.bgcolor && !src.bgColor) src.bgColor = src.bgcolor;
    // ensure all keys exist
    const merged = { ...schema, ...src };
    // ensure id is always a string
    merged.id = String(merged.id || "");
    if (!merged.optionsSource || !["api", "manual"].includes(merged.optionsSource)) {
      merged.optionsSource =
        merged.optionsApiSource && String(merged.optionsApiSource).trim()
          ? "api"
          : "manual";
    }
    // 如果单元格的attributes中没有id属性，则自动生成一个基于行号和列名的id
    // 这样可以区分第一次创建和用户主动清空的情况
    if (!Object.prototype.hasOwnProperty.call(src, "id")) {
      // 不在设计时即时生成ID，只在保存时生成
      merged.id = "";
    }
    // 如果是表单类型的单元格但id为空，也自动生成id
    else if (
      isFormCellType(merged.type) &&
      (!merged.id || String(merged.id).trim() === "")
    ) {
      // 不在设计时即时生成ID，只在保存时生成
      console.log(`⚠️ Form cell [${row},${col}] has empty id, will be generated on save`);
    }
    assignInPlace(state.cellAttributes, merged);
    // update the tBody cell attributes as well
    state.tBody[row][col].attributes = { ...merged };
    // ensure stable keys for draggable
    state.cellAttributes.options = ensureOptionKeys(state.cellAttributes.options);
    // no extra UI-only sync needed
  } else {
    const list = state.selectedCells.map(({ row, col }) => {
      const a = JSON.parse(JSON.stringify(state.tBody[row][col].attributes || {}));
      if (a && a.bgcolor && !a.bgColor) a.bgColor = a.bgcolor;
      return { ...schema, ...a };
    });
    if (!list.length) return;
    // neutral fallbacks for content/type so content controls stay hidden on multi-select when mixed
    const mixedFallback = {
      ...schema,
      id: "",
      text: "",
      formula: "",
      type: "",
    };
    const result = { ...mixedFallback };
    Object.keys(schema).forEach((k) => {
      const first = list[0][k];
      const allSame = list.every((o) => {
        const val1 = o[k];
        const val2 = first;
        // 对于数组和对象，使用深比较
        if (Array.isArray(val1) && Array.isArray(val2)) {
          return JSON.stringify(val1.sort()) === JSON.stringify(val2.sort());
        }
        if (
          typeof val1 === "object" &&
          val1 !== null &&
          typeof val2 === "object" &&
          val2 !== null
        ) {
          return JSON.stringify(val1) === JSON.stringify(val2);
        }
        return val1 === val2;
      });
      result[k] = allSame ? first : mixedFallback[k];
    });
    if (!result.optionsSource || !["api", "manual"].includes(result.optionsSource)) {
      result.optionsSource =
        result.optionsApiSource && String(result.optionsApiSource).trim()
          ? "api"
          : "manual";
    }
    assignInPlace(state.cellAttributes, result);
    // ensure stable keys when options identical across cells
    state.cellAttributes.options = ensureOptionKeys(state.cellAttributes.options);
    // no extra UI-only sync needed
  }
}

let debounceChangeCellAttributesTimer = null;
function debounceChangeCellAttributes(timeout = 300) {
  if (debounceChangeCellAttributesTimer) clearTimeout(debounceChangeCellAttributesTimer);
  debounceChangeCellAttributesTimer = setTimeout(() => {
    onCellAttributesChange();
  }, timeout);
}

// 根据字段类型和名称自动生成placeholder
function generatePlaceholder(fieldId, fieldType) {
  if (!fieldId) return "";

  // 查找对应的字段信息
  const field = state.fields.find((f) => f.id === fieldId);
  if (!field) return "";

  const fieldName = field.name || fieldId;

  // 根据字段类型生成不同的placeholder
  switch (fieldType) {
    case "input":
      return `请输入${fieldName}`;
    case "number":
      return `请输入${fieldName}`;
    case "date":
      return `请选择${fieldName}`;
    case "datetime":
      return `请选择${fieldName}`;
    case "select":
      return `请选择${fieldName}`;
    case "radio":
      return `请选择${fieldName}`;
    case "checkbox":
      return `请选择${fieldName}`;
    case "signature":
      return `请${fieldName}`;
    case "signatureDate":
      return `请选择${fieldName}`;
    case "text":
      return fieldName;
    case "signdate":
      return `请选择${fieldName}`;
    default:
      return `请输入${fieldName}`;
  }
}

// 判断是否为表单类型的单元格（需要权限组配置的类型）
function isFormCellType(type) {
  const formCellTypes = [
    "input",
    "number",
    "date",
    "datetime",
    "select",
    "radio",
    "checkbox",
    "ngok_radio",
  ];
  return formCellTypes.includes(type);
}

function onCellAttributesChange() {
  recordEditing();

  // 检测字段id是否发生变化，如果变化了且placeholder为空，则自动生成placeholder
  if (state.selectedCells.length === 1) {
    const { row, col } = state.selectedCells[0];
    const cellAttrs = state.tBody[row][col].attributes;
    const oldId = cellAttrs.id;
    const newId = state.cellAttributes.id;

    // 如果字段id发生变化且当前placeholder为空，则自动生成placeholder
    if (
      oldId !== newId &&
      newId &&
      (!state.cellAttributes.placeholder ||
        state.cellAttributes.placeholder.trim() === "")
    ) {
      const autoPlaceholder = generatePlaceholder(newId, state.cellAttributes.type);
      if (autoPlaceholder) {
        state.cellAttributes.placeholder = autoPlaceholder;
        console.log("🎯 Auto-generated placeholder:", autoPlaceholder);
      }
    }

    // 如果单元格类型变为表单类型且id为空，自动生成id
    const oldType = cellAttrs.type;
    const newType = state.cellAttributes.type;
    if (
      oldType !== newType &&
      isFormCellType(newType) &&
      (!state.cellAttributes.id || String(state.cellAttributes.id).trim() === "")
    ) {
      // 不在设计时即时生成ID，只在保存时生成
      console.log(
        `⚠️ Form cell type changed to ${newType}, ID will be generated on save`
      );
    }
  }

  console.log("🔧 Cell attributes changing:", {
    selectedCells: state.selectedCells.length,
    cellAttributes: state.cellAttributes,
    currentId: state.cellAttributes.id,
  });

  const isMulti = state.selectedCells.length > 1;
  const styleKeys = new Set([
    "align",
    "valign",
    "bgColor",
    "color",
    "fontWeight",
    "fontSize",
    "border",
    "borderColor",
    "fontStyle",
    "textDecoration",
    "borderTop",
    "borderBottom",
    "borderLeft",
    "borderRight",
    "permissionGroup", // 添加权限组到可批量应用的属性中
  ]);
  const uiOnlyKeys = new Set([]);
  state.selectedCells.forEach(({ row, col }) => {
    const cellAttrs = state.tBody[row][col].attributes;
    console.log(`📝 Updating cell [${row},${col}]:`, {
      before: cellAttrs.id,
      after: state.cellAttributes.id,
      cellType: cellAttrs.type,
    });

    Object.keys(state.cellAttributes).forEach((key) => {
      if (uiOnlyKeys.has(key)) return;
      if (isMulti && !styleKeys.has(key)) return; // don't touch content/type on multi-select
      const val = state.cellAttributes[key];
      const isBool = typeof val === "boolean";
      // 允许应用所有值，包括 null 和 undefined，这样用户可以清空字段
      // 特别地，对于id字段，始终应用值以确保字段绑定正确
      if (isBool || val !== undefined || key === "id") {
        // deep clone complex structures to avoid shared references
        cellAttrs[key] =
          Array.isArray(val) || typeof val === "object"
            ? JSON.parse(JSON.stringify(val))
            : val;
      }
    });
    // 只有在单元格属性初始化时（id完全不存在）才自动生成id
    // 不在这里自动生成，避免干扰用户的清空操作
  });
  // keep selectedCell mirror in sync for the right panel bindings
  if (state.selectedCells.length === 1) {
    const { row, col } = state.selectedCells[0];
    state.selectedCell = state.tBody[row][col];
    console.log("✅ Cell attributes updated successfully:", {
      cellId: state.selectedCell.id,
      attributes: state.selectedCell.attributes,
    });
  }
}

// 处理OptionsInput组件的options-change事件
function onOptionsChange(options, apiSource, apiParser, optionsSource) {
  // 更新cellAttributes中的选项相关属性
  state.cellAttributes.options = options;
  state.cellAttributes.optionsApiSource = apiSource;
  state.cellAttributes.optionsApiParser = apiParser;
  state.cellAttributes.optionsSource = optionsSource;

  // 触发单元格属性变更
  onCellAttributesChange();
}

function onCellTypeChanged() {
  // clear content for types that should not keep text
  const t = state.cellAttributes.type;
  if (t === "image") state.cellAttributes.text = "";
  if (t === "formula") state.cellAttributes.formula = "";

  // 如果单元格类型变为表单类型且没有id，则自动生成基于行列的id
  if (
    isFormCellType(t) &&
    state.selectedCells.length === 1 &&
    (!state.cellAttributes.id || String(state.cellAttributes.id).trim() === "")
  ) {
    // 不在设计时即时生成ID，只在保存时生成
    console.log(`⚠️ Form cell type changed to ${t}, ID will be generated on save`);
  }

  // reset placeholder for unsupported types
  // reset placeholder for unsupported types
  const placeholderSupported = [
    "input",
    "select",
    "date",
    "datetime",
    "signdate",
    "signatureDate",
  ];
  if (!placeholderSupported.includes(t)) {
    state.cellAttributes.placeholder = "";
  } else if (
    state.cellAttributes.id &&
    (!state.cellAttributes.placeholder || state.cellAttributes.placeholder.trim() === "")
  ) {
    // 如果字段类型支持placeholder且当前有字段id但placeholder为空，则自动生成placeholder
    const autoPlaceholder = generatePlaceholder(state.cellAttributes.id, t);
    if (autoPlaceholder) {
      state.cellAttributes.placeholder = autoPlaceholder;
      console.log("🎯 Auto-generated placeholder on type change:", autoPlaceholder);
    }
  }

  // 处理权限组：只在表单类型单元格时保留权限组
  if (!isFormCellType(t)) {
    state.cellAttributes.permissionGroup = [];
  }
  if (["checkbox", "radio", "select", "ngok_radio"].includes(t)) {
    // initialize options from existing options; deep clone and normalize
    const list = JSON.parse(
      JSON.stringify(
        state.selectedCells.length === 1
          ? state.tBody[state.selectedCells[0].row][state.selectedCells[0].col].attributes
              .options || []
          : state.cellAttributes.options || []
      )
    );
    (list || []).forEach((o) => {
      if (!o.value) o.value = o.label;
    });
    state.cellAttributes.options = ensureOptionKeys(list);
    // default source: API if URL exists, otherwise manual
    const hasApi = !!String(state.cellAttributes.optionsApiSource || "").trim();
    state.cellAttributes.optionsSource = hasApi ? "api" : "manual";

    // Set default options for ngok_radio if no options exist
    if (
      t === "ngok_radio" &&
      (!state.cellAttributes.options || state.cellAttributes.options.length === 0)
    ) {
      state.cellAttributes.options = ensureOptionKeys([
        { label: "NG", value: "NG" },
        { label: "OK", value: "OK" },
      ]);
    }
  } else {
    // do nothing
  }
  onCellAttributesChange();
}

function ensureOptionKeys(list) {
  return (list || []).map((o) => ({
    __key: o.__key || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ...o,
  }));
}

// map horizontal/vertical alignment to flex styles for form previews
function hToJustify(align) {
  if (align === "center") return "center";
  if (align === "right") return "flex-end";
  return "flex-start";
}
function vToAlign(valign) {
  if (valign === "top") return "flex-start";
  if (valign === "bottom") return "flex-end";
  return "center";
}
function cellFormFlexStyle(attrs = {}) {
  // container that holds the control; make it fill the cell and honor align/valign
  return {
    width: "100%",
    height: "100%",
    display: "flex",
    justifyContent: hToJustify(attrs.align),
    alignItems: vToAlign(attrs.valign),
  };
}
function choiceGroupStyle(attrs = {}) {
  // inner group (checkbox/radio) should not override parent alignment, but when it wraps, use flex-start/center/end
  return {
    width: "100%",
    justifyContent: hToJustify(attrs.align),
  };
}

function formatColIndex(index) {
  const arr = [];
  let num = index;
  while (num >= 0) {
    const mod = num % 26;
    arr.unshift(mod);
    num = Math.floor(num / 26) - 1;
  }
  return arr.map((item) => String.fromCharCode(item + 65)).join("");
}

// 确保所有表单类型的单元格都有id（只在保存时调用）
function ensureFormCellIdsForSave(table) {
  if (!Array.isArray(table)) return table;

  const newFields = [];
  let fieldsUpdated = false;

  table.forEach((row, rowIndex) => {
    if (!Array.isArray(row)) return;

    row.forEach((cell, colIndex) => {
      if (cell && cell.attributes && isFormCellType(cell.attributes.type)) {
        if (!cell.attributes.id || String(cell.attributes.id).trim() === "") {
          const autoId = `${rowIndex + 1}${formatColIndex(colIndex)}`;
          cell.attributes.id = autoId;
          console.log(
            `🎯 Auto-generated id for form cell [${rowIndex},${colIndex}]: ${autoId}`
          );

          // 检查fields中是否已有该字段
          const existingField = state.fields.find((f) => f.id === autoId);
          if (!existingField) {
            // 生成字段名称
            const fieldName = generateFieldName(cell.attributes.type, rowIndex, colIndex);

            // 创建新的字段对象
            const newField = {
              id: autoId,
              name: fieldName,
              type: cell.attributes.type,
              required: false,
              defaultValue: null,
              description: `自动生成的字段 (${rowIndex + 1}行${formatColIndex(
                colIndex
              )}列)`,
              isSystem: false,
            };

            newFields.push(newField);
            fieldsUpdated = true;
            console.log(`📝 Auto-generated field:`, newField);
          }
        }
      }
    });
  });

  // 如果有新字段，添加到state.fields并emit更新事件
  if (fieldsUpdated && newFields.length > 0) {
    state.fields.push(...newFields);
    emit("update:fields", [...state.fields]);
    console.log(`🔄 Emitted update:fields with ${newFields.length} new fields`);
  }

  return table;
}
function formatColCharToIndex(char) {
  const arr = char.split("");
  let num = 0;
  arr.forEach((item, index) => {
    num += (item.charCodeAt() - 65) * 26 ** (arr.length - index - 1);
  });
  return num;
}

// 生成字段名称
function generateFieldName(fieldType, rowIndex, colIndex) {
  const typeLabels = {
    input: "输入框",
    number: "数字",
    date: "日期",
    datetime: "日期时间",
    select: "下拉选择",
    radio: "单选",
    checkbox: "多选",
  };

  const typeLabel = typeLabels[fieldType] || fieldType;
  const position = `${rowIndex + 1}行${formatColIndex(colIndex)}列`;

  return `${typeLabel}_${position}`;
}

function isCellSelected(rowIndex, colIndex) {
  if (!selectionSet.value || selectionSet.value.size === 0) return false;
  return selectionSet.value.has(`${rowIndex}-${colIndex}`);
}

let mouseMovePending = false;
function mouseMove(e) {
  if (mouseMovePending) return;
  mouseMovePending = true;
  requestAnimationFrame(() => {
    mouseMovePending = false;
    if (!(e && e.target) && !state.moveId) return;
    let vm = e && e.target ? e.target : state.moveId;
    if (vm && vm.nodeName !== "TD") vm = vm.closest("td");
    if (!vm) return;
    if (!state.moveId) state.moveId = vm;
    try {
      if (state.moveId.parentNode.rowIndex < 0) return;
      if (state.selecting) {
        // Update selection rectangle instead of selectedCells
        updateSelectionRect(e);
      }
    } catch (error) {
      // eslint-disable-next-line no-console
      console.log(error);
    }
  });
}

// Update selection rectangle position
function updateSelectionRect(e) {
  const tableContainer = document.getElementById("table-container");
  if (!tableContainer) return;

  const rect = tableContainer.getBoundingClientRect();
  const scale = state.tableScale / 100;

  // Calculate mouse position relative to table container, accounting for scroll
  // Since selection rect is inside table-canvas which has transform:scale, we need to divide by scale
  const mouseX = (e.clientX - rect.left + tableContainer.scrollLeft) / scale;
  const mouseY = (e.clientY - rect.top + tableContainer.scrollTop) / scale;

  // Update selection rectangle end position
  state.selectionRect.endX = mouseX;
  state.selectionRect.endY = mouseY;

  // Calculate end row and column
  const endRowCol = getRowColFromPosition(mouseX, mouseY);
  state.selectionRect.endRow = endRowCol.row;
  state.selectionRect.endCol = endRowCol.col;

  // Only show selection rectangle if mouse has moved more than threshold distance
  const distance = Math.sqrt(
    Math.pow(mouseX - state.selectionRect.startX, 2) +
      Math.pow(mouseY - state.selectionRect.startY, 2)
  );
  const threshold = 5; // pixels

  if (distance > threshold) {
    state.selectionRect.visible = true;
  }
}

// Get row and column from mouse position
function getRowColFromPosition(x, y) {
  let accX = 0;
  let col = 0;
  for (let i = 0; i < state.colsWidth.length; i++) {
    const colWidth = (state.colsWidth[i] || 10) * 5;
    if (x < accX + colWidth) {
      col = i;
      break;
    }
    accX += colWidth;
  }
  if (col >= state.colsWidth.length) col = state.colsWidth.length - 1;

  let accY = 0;
  let row = 0;
  for (let i = 0; i < state.rowsHeight.length; i++) {
    const rowHeight = state.rowsHeight[i] || 30;
    if (y < accY + rowHeight) {
      row = i;
      break;
    }
    accY += rowHeight;
  }
  if (row >= state.rowsHeight.length) row = state.rowsHeight.length - 1;

  return { row, col };
}

// Calculate final selected cells from selection rectangle
function calculateSelectedCellsFromRect() {
  const rect = state.selectionRect;
  const startRow = Math.min(rect.startRow, rect.endRow);
  const endRow = Math.max(rect.startRow, rect.endRow);
  const startCol = Math.min(rect.startCol, rect.endCol);
  const endCol = Math.max(rect.startCol, rect.endCol);

  const selectedCells = [];
  const processedCells = new Set(); // 用于避免重复处理已合并的单元格

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if (state.tBody[row] && state.tBody[row][col]) {
        const cell = state.tBody[row][col];

        // 如果这个单元格是合并单元格的主单元格（有cols和rows属性且都大于0）
        if (cell.cols && cell.rows && cell.cols > 0 && cell.rows > 0) {
          // 检查是否已经处理过这个合并单元格
          const cellKey = `${row}-${col}`;
          if (processedCells.has(cellKey)) continue;

          // 将合并单元格的所有子单元格都添加到选择中
          for (let r = row; r < row + cell.rows; r++) {
            for (let c = col; c < col + cell.cols; c++) {
              if (state.tBody[r] && state.tBody[r][c]) {
                selectedCells.push({ row: r, col: c });
                processedCells.add(`${r}-${c}`);
              }
            }
          }
        }
        // 如果这个单元格是独立的单元格（cols和rows都为1或未定义）
        else if ((!cell.cols || cell.cols === 1) && (!cell.rows || cell.rows === 1)) {
          const cellKey = `${row}-${col}`;
          if (!processedCells.has(cellKey)) {
            selectedCells.push({ row, col });
            processedCells.add(cellKey);
          }
        }
        // 如果这个单元格是合并单元格的子单元格（cols和rows都为0）
        else if (cell.cols === 0 && cell.rows === 0) {
          // 找到这个子单元格所属的主单元格
          let mainCellFound = false;
          for (
            let r = Math.max(0, row - 10);
            r <= Math.min(state.tBody.length - 1, row + 10);
            r++
          ) {
            for (
              let c = Math.max(0, col - 10);
              c <= Math.min(state.tBody[0].length - 1, col + 10);
              c++
            ) {
              if (
                state.tBody[r] &&
                state.tBody[r][c] &&
                state.tBody[r][c].cols &&
                state.tBody[r][c].rows &&
                r <= row &&
                row < r + state.tBody[r][c].rows &&
                c <= col &&
                col < c + state.tBody[r][c].cols
              ) {
                const mainCellKey = `${r}-${c}`;
                if (!processedCells.has(mainCellKey)) {
                  // 将整个合并单元格添加到选择中
                  for (let mr = r; mr < r + state.tBody[r][c].rows; mr++) {
                    for (let mc = c; mc < c + state.tBody[r][c].cols; mc++) {
                      if (state.tBody[mr] && state.tBody[mr][mc]) {
                        selectedCells.push({ row: mr, col: mc });
                        processedCells.add(`${mr}-${mc}`);
                      }
                    }
                  }
                }
                mainCellFound = true;
                break;
              }
            }
            if (mainCellFound) break;
          }
        }
      }
    }
  }
  return selectedCells;
}

function mouseDown(e) {
  if (!(e && e.target)) return;
  if (e.button !== 0) return; // only handle left click
  e.preventDefault();
  state.lastState = JSON.parse(JSON.stringify(state.tBody));
  let el = e.target;
  if (el && el.nodeName !== "TD") el = el.closest("td");
  if (!el || !el.parentNode) return;
  state.moveId = el;

  // Initialize selection rectangle - only record coordinates, no selection logic
  const tableContainer = document.getElementById("table-container");
  if (tableContainer) {
    const rect = tableContainer.getBoundingClientRect();
    const scale = state.tableScale / 100;
    // Since selection rect is inside table-canvas which has transform:scale, we need to divide by scale
    const startX = (e.clientX - rect.left + tableContainer.scrollLeft) / scale;
    const startY = (e.clientY - rect.top + tableContainer.scrollTop) / scale;

    state.selectionRect = {
      visible: false, // Don't show initially, wait for drag
      startX,
      startY,
      endX: startX,
      endY: startY,
      startRow: el.parentNode.rowIndex,
      startCol: el.cellIndex,
      endRow: el.parentNode.rowIndex,
      endCol: el.cellIndex,
    };
  }

  // Start selecting state
  state.selecting = true;
}

function onTableMouseDown(e) {
  if (e.button !== 0) return; // only left click for selection
  // only handle events originating from table TDs
  const target = e.target;
  if (!target || !(target.closest && target.closest("table"))) return;
  const td = target.closest("td");
  if (!td) return;
  mouseDown(e);
}
function onTableMouseMove(e) {
  mouseMove(e);
}
function onTableMouseUp(e) {
  mouseUp(e);
}

function onTableDoubleClick(e) {
  if (e.button !== 0) return; // only left click
  // only handle events originating from table TDs
  const target = e.target;
  if (!target || !(target.closest && target.closest("table"))) return;
  const td = target.closest("td");
  if (!td) return;

  // Focus the cell input if it's a text type cell
  if (state.selectedCells.length === 1 && state.cellAttributes.type === "text") {
    nextTick(() => {
      const el = document.getElementById("cellInput");
      if (el) {
        el.focus();
        el.setSelectionRange(0, el.value.length);
      }
    });
  }
}

function mouseUp(e) {
  //   const nowState = JSON.stringify(state.tBody);
  //   if (nowState !== JSON.stringify(state.lastState))
  //     recordEditing(state.lastState);
  if (!(e && e.target)) return;
  state.moveId.resizeHeight = false;
  state.moveId.resizeWidth = false;
  state.moveId.style.cursor = "default";
  state.selecting = false;

  // Perform selection logic here
  // Check if we have valid selection rectangle data (either visible or from initial click)
  if (state.selectionRect.startRow !== -1 && state.selectionRect.startCol !== -1) {
    const rect = state.selectionRect;
    const startRow = Math.min(rect.startRow, rect.endRow);
    const endRow = Math.max(rect.startRow, rect.endRow);
    const startCol = Math.min(rect.startCol, rect.endCol);
    const endCol = Math.max(rect.startCol, rect.endCol);

    // Check if it's a single cell selection (no drag or very small drag)
    const isSingleCell = startRow === endRow && startCol === endCol;

    if (isSingleCell) {
      // Single cell selection
      let row = startRow;
      let col = startCol;
      const cell = state.tBody[row][col];

      // If this is a hidden cell in a merged cell, find the start cell
      if (cell && (cell.cols === 0 || cell.rows === 0)) {
        const startCell = findMergeStartCell({ row, col });
        if (startCell) {
          row = startCell.row;
          col = startCell.col;
        }
      }

      state.selectedCells = [{ row, col }];
      state.selectedCell = state.tBody[row][col];
    } else {
      // Multi-cell selection from rectangle
      const selectedCells = calculateSelectedCellsFromRect();
      if (selectedCells.length > 0) {
        state.selectedCells = selectedCells;
        // For multi-cell selection, use the first cell, but ensure it's not hidden
        let firstCell = selectedCells[0];
        const cell = state.tBody[firstCell.row][firstCell.col];
        if (cell && (cell.cols === 0 || cell.rows === 0)) {
          const startCell = findMergeStartCell(firstCell);
          if (startCell) {
            firstCell = startCell;
          }
        }
        state.selectedCell = state.tBody[firstCell.row][firstCell.col];
      }
    }

    // Hide selection rectangle
    state.selectionRect.visible = false;
  }

  // Apply cell attributes and handle UI updates
  applyCellAttributes();
  if (state.selectedCells.length === 1) {
    state.cellHeight = state.selectedCell.height;
    state.cellWidth = state.selectedCell.width;
  } else {
    state.cellHeight = 0;
    state.cellWidth = 0;
  }
}
function onMouseLeave() {
  state.moveId = null;

  // Only clear selection if we're currently selecting (dragging)
  if (state.selecting) {
    state.selecting = false;
    // Hide selection rectangle when mouse leaves during selection
    state.selectionRect.visible = false;
    // Clear any pending selection that hasn't been completed
    state.selectedCells = [];
    state.selectedCell = null;
    state.cellHeight = 0;
    state.cellWidth = 0;
  }
  // If not selecting, preserve the current selection
}

function editRowHeight(index) {
  state.editingRowRuleIndex = index;
  state.editingRowRuleHeight = state.rowsHeight[index];
  nextTick(() => {
    setTimeout(() => {
      const el = document.getElementById(`rowRulerInput_${index}`);
      if (el) {
        el.focus();
        el.setSelectionRange(0, el.value.length);
      }
    }, 0);
  });
}
function editColWidth(index) {
  state.editingColRuleIndex = index;
  state.editingColRuleWidth = state.colsWidth[index] * 5;
  nextTick(() => {
    setTimeout(() => {
      const el = document.getElementById(`colRulerInput_${index}`);
      if (el) {
        el.focus();
        el.setSelectionRange(0, el.value.length);
      }
    }, 0);
  });
}
function onRowRulerInputBlur() {
  state.editingRowRuleIndex = -1;
}
function onColRulerInputBlur() {
  state.editingColRuleIndex = -1;
}
function onRowRulerInputEnter() {
  if (!state.editingRowRuleHeight) return;
  recordEditing();
  state.rowsHeight.splice(state.editingRowRuleIndex, 1, state.editingRowRuleHeight * 1);
  state.tBody[state.editingRowRuleIndex].forEach((col, colIndex) => {
    col.height = state.editingRowRuleHeight * 1;
  });
  // 修正所有合并单元格的displayHeight
  state.tBody.forEach((rowArr, rowIdx) => {
    rowArr.forEach((cell, colIdx) => {
      if (cell && cell.rows > 1) {
        let displayHeight = 0;
        for (let i = 0; i < cell.rows; i += 1) {
          displayHeight += state.rowsHeight[rowIdx + i] || 30;
        }
        cell.displayHeight = displayHeight;
      } else if (cell && cell.rows === 1) {
        cell.displayHeight = state.rowsHeight[rowIdx] || 30;
      }
    });
  });
  state.editingRowRuleIndex = -1;
}
function onColRulerInputEnter() {
  if (!state.editingColRuleWidth) return;
  recordEditing();
  state.colsWidth.splice(state.editingColRuleIndex, 1, state.editingColRuleWidth / 5);
  // 先更新本列所有cell的width
  state.tBody.forEach((row) => {
    row[state.editingColRuleIndex].width = state.editingColRuleWidth * 1;
  });
  // 修正所有合并单元格的displayWidth
  state.tBody.forEach((rowArr, rowIdx) => {
    rowArr.forEach((cell, colIdx) => {
      if (cell && cell.cols > 1) {
        let displayWidth = 0;
        for (let i = 0; i < cell.cols; i += 1) {
          displayWidth += (state.colsWidth[colIdx + i] || 10) * 5;
        }
        cell.displayWidth = displayWidth;
      } else if (cell && cell.cols === 1) {
        cell.displayWidth = (state.colsWidth[colIdx] || 10) * 5;
      }
    });
  });
  state.editingColRuleIndex = -1;
}

function createRow(rowIndex) {
  if (rowIndex >= 0 && state.tBody[rowIndex]) {
    const row = state.tBody[rowIndex];
    const copiedRow = JSON.parse(JSON.stringify(row));
    return copiedRow;
  }
  const defaultRow = [];
  for (let i = 0; i < maxCols.value; i += 1) {
    defaultRow.push({
      cols: 1,
      rows: 1,
      id: i,
      attributes: JSON.parse(JSON.stringify(state.defaultCellAttributes)),
      width: state.colsWidth[i] ? state.colsWidth[i] * 5 : 50,
      height: 40,
    });
  }
  return defaultRow;
}

function handleRowCommand(e) {
  const { command, rowIndex } = e;
  switch (command) {
    case "delete": {
      const row = state.tBody[rowIndex];
      row.forEach((c, cIndex) => {
        const cell = { row: rowIndex, col: cIndex };
        if (c.rows === 0) {
          const startCell = findMergeStartCell(cell);
          if (startCell) state.tBody[startCell.row][startCell.col].rows -= 1;
        } else {
          splitCell(cell);
        }
      });
      state.tBody.splice(rowIndex, 1);
      recalcAllSizes();
      break;
    }
    case "addBefore":
      state.tBody.splice(rowIndex, 0, handleNewRowCreationBefore(rowIndex));
      recalcAllSizes();
      break;
    case "addAfter":
      state.tBody.splice(rowIndex + 1, 0, handleNewRowCreationAfter(rowIndex));
      recalcAllSizes();
      break;
    case "add":
      addRow();
      break;
    default:
      break;
  }
}

function addRow() {
  recordEditing();
  const defaultRow = createRow();
  state.tBody.push(defaultRow);
  recalcAllSizes();
}

function addColumn() {
  recordEditing();
  if (!state.tBody.length) {
    // initialize with one row to allow adding columns when empty
    // initEmptyTable(1, Math.max(1, state.colsWidth.length || 1));
  }
  state.colsWidth.push(10);
  state.tBody.forEach((row) => {
    row.push({
      cols: 1,
      rows: 1,
      id: row.length,
      attributes: JSON.parse(JSON.stringify(state.defaultCellAttributes)),
      width: 50,
      height: row[0].height,
    });
  });
  recalcAllSizes();
  nextTick(() => {
    const tableContainer = document.getElementById("table-container");
    tableContainer.scrollLeft = tableContainer.scrollWidth;
    state.tableContainerScrollLeft = tableContainer.scrollLeft;
  });
}

function findMergeStartCell(cell) {
  const { row, col } = cell;
  if (row < 0) return undefined;
  const cellInfo = state.tBody[row][col];
  if (cellInfo.rows === 0) return findMergeStartCell({ row: row - 1, col });
  return cell;
}

function mergeCells() {
  if (state.selectedCells.length <= 1) return;
  recordEditing();
  const firstCell = state.selectedCells[0];
  const lastCell = state.selectedCells[state.selectedCells.length - 1];
  const cols = lastCell.col - firstCell.col + 1;
  const rows = lastCell.row - firstCell.row + 1;
  const firstCellRef = state.tBody[firstCell.row][firstCell.col];
  firstCellRef.cols = cols;
  firstCellRef.rows = rows;
  let displayWidth = 0;
  let displayHeight = 0;
  for (let i = 0; i < cols; i += 1)
    displayWidth += state.colsWidth[firstCell.col + i] * 5;
  for (let i = 0; i < rows; i += 1)
    displayHeight += state.rowsHeight[firstCell.row + i] * 1;
  firstCellRef.displayWidth = displayWidth * 1;
  firstCellRef.displayHeight = displayHeight * 1;
  for (let i = firstCell.row; i <= lastCell.row; i += 1) {
    for (let j = firstCell.col; j <= lastCell.col; j += 1) {
      if (i === firstCell.row && j === firstCell.col) continue;
      state.tBody[i][j].cols = 0;
      state.tBody[i][j].rows = 0;
    }
  }
  state.selectedCells = [firstCell];
  state.cellHeight = state.selectedCell.height * 1;
  state.cellWidth = state.selectedCell.width * 1;
  // 合并单元格后刷新尺寸和标尺
  recalcAllSizes();
}

function splitCell(targetCell = null) {
  if (state.selectedCells.length !== 1 && !targetCell) return;
  recordEditing();
  const cell = targetCell || state.selectedCells[0];
  const cols = state.tBody[cell.row][cell.col].cols;
  const rows = state.tBody[cell.row][cell.col].rows;
  if (cols <= 1 && rows <= 1) return;
  const element = proxy?.$refs?.[`row-${cell.row}-col-${cell.col}`]?.[0];
  // element can be used if needed
  const firstCellRef = state.tBody[cell.row][cell.col];
  firstCellRef.cols = 1;
  firstCellRef.rows = 1;
  firstCellRef.displayWidth = (state.colsWidth[cell.col] || 10) * 5;
  firstCellRef.displayHeight = state.rowsHeight[cell.row];
  for (let i = cell.row; i < cell.row + rows; i += 1) {
    for (let j = cell.col; j < cell.col + cols; j += 1) {
      if (i === cell.row && j === cell.col) continue;
      state.tBody[i][j].cols = 1;
      state.tBody[i][j].rows = 1;
    }
  }
  // 拆分单元格后刷新尺寸和标尺
  recalcAllSizes();
}

function handleNewRowCreationBefore(row) {
  recordEditing();
  let newRow = createRow(row);
  const hasBeenMerged = newRow.some((item) => item.rows === 0);
  let isAffected = false;
  if (hasBeenMerged) {
    let index = row;
    let flag = true;
    while (index > 0 && flag) {
      index -= 1;
      const prevRow = state.tBody[index];
      const prevRowHasBeenMerged = prevRow.some((item) => item.rows > 1);
      if (prevRowHasBeenMerged) {
        prevRow.forEach((item) => {
          if (item.rows > 1) item.rows += 1;
        });
        flag = false;
        isAffected = true;
      }
    }
  }
  if (!isAffected) newRow = createRow();
  newRow.forEach((r, index) => {
    if (r.rows > 1) {
      r.rows = 1;
      newRow[index + 1].cols = 1;
      newRow[index + 1].rows = 1;
    }
    if (r.cols > 1) r.cols = 1;
  });
  return newRow;
}

function handleNewRowCreationAfter(row) {
  recordEditing();
  let newRow = createRow(row);
  const hasBeenMerged = newRow.some((item) => item.rows === 0);
  const isSelfMerged = newRow.some((item) => item.rows > 1);
  if (hasBeenMerged || isSelfMerged) {
    let index = row;
    let flag = true;
    while (index >= 0 && flag) {
      const prevRow = state.tBody[index];
      const prevRowHasBeenMerged = prevRow.some((item) => item.rows > 1);
      if (prevRowHasBeenMerged) {
        prevRow.forEach((item) => {
          if (item.rows > 1) item.rows += 1;
        });
        flag = false;
      }
      index -= 1;
    }
  }
  if (isSelfMerged) newRow = createRow(row + 1);
  return newRow;
}

function changeCellWidth(width) {
  if (!width) return;
  width *= 1;
  recordEditing();
  if (state.selectedCells.length !== 1) return;
  const { row, col } = state.selectedCells[0];
  state.colsWidth.splice(col, 1, width / 5);
  // 先更新本列所有cell的width
  state.tBody.forEach((_row) => {
    const cell = _row[col];
    cell.width = width;
  });
  // 修正所有合并单元格的displayWidth
  state.tBody.forEach((rowArr, rowIdx) => {
    rowArr.forEach((cell, colIdx) => {
      if (cell && cell.cols > 1) {
        let displayWidth = 0;
        for (let i = 0; i < cell.cols; i += 1) {
          displayWidth += (state.colsWidth[colIdx + i] || 10) * 5;
        }
        cell.displayWidth = displayWidth;
      } else if (cell && cell.cols === 1) {
        cell.displayWidth = (state.colsWidth[colIdx] || 10) * 5;
      }
    });
  });
}

function changeCellHeight(height) {
  if (!height) return;
  height *= 1;
  recordEditing();
  if (state.selectedCells.length !== 1) return;
  const { row, col } = state.selectedCells[0];
  state.rowsHeight.splice(row, 1, height);
  state.tBody[row].forEach((cell) => {
    const { rows } = cell;
    cell.height = height;
    let displayHeight = 0;
    for (let i = 0; i < rows; i += 1) displayHeight += state.rowsHeight[row + i];
    cell.displayHeight = displayHeight;
  });
}

function onColRulerMouseDown(index, evt) {
  if (evt && evt.button !== 0) return;
  if (evt && evt.preventDefault) evt.preventDefault();
  const target = evt.currentTarget;
  if (target && target.getBoundingClientRect) {
    const rect = target.getBoundingClientRect();
    const offset = rect.right - evt.clientX;
    if (offset > rect.width || offset < 0) return;
    // near-right handle => resize, otherwise start selection of entire column
    if (offset <= 14) {
      const startPx = (() => {
        const unit = state.colsWidth[index];
        if (unit) return unit * 5;
        const row0 = state.tBody[0];
        if (row0 && row0[index] && row0[index].width) return row0[index].width * 1;
        return 50;
      })();
      state.rulerDragging = {
        type: "col",
        index,
        startClient: evt.clientX,
        startValue: startPx,
      };
      return;
    }
  }
  startRulerSelection("col", index);
}
function onColHandleMouseDown(index, side, evt) {
  if (evt && evt.button !== 0) return;
  if (evt && evt.preventDefault) evt.preventDefault();
  const dragIndex = side === "left" ? Math.max(0, index - 1) : index;
  const startPx = (() => {
    const unit = state.colsWidth[dragIndex];
    if (unit) return unit * 5;
    const row0 = state.tBody[0];
    if (row0 && row0[dragIndex] && row0[dragIndex].width)
      return row0[dragIndex].width * 1;
    return 50;
  })();
  state.rulerDragging = {
    type: "col",
    index: dragIndex,
    startClient: evt.clientX,
    startValue: startPx,
  };
}
function onRowRulerMouseDown(index, evt) {
  if (evt && evt.button !== 0) return;
  if (evt && evt.preventDefault) evt.preventDefault();
  const target = evt.currentTarget;
  if (target && target.getBoundingClientRect) {
    const rect = target.getBoundingClientRect();
    const offset = rect.bottom - evt.clientY;
    if (offset > rect.height || offset < 0) return;
    // near-bottom handle => resize, otherwise start selection of entire row
    if (offset <= 14) {
      const startH = (() => {
        const h = state.rowsHeight[index];
        if (h) return h * 1;
        const row = state.tBody[index];
        if (row && row.length) {
          const real = row.find((c) => c && c.rows >= 1);
          if (real && real.height) return real.height * 1;
        }
        return 30;
      })();
      state.rulerDragging = {
        type: "row",
        index,
        startClient: evt.clientY,
        startValue: startH,
      };
      return;
    }
  }
  startRulerSelection("row", index);
}
function onRowHandleMouseDown(index, side, evt) {
  if (evt && evt.button !== 0) return;
  if (evt && evt.preventDefault) evt.preventDefault();
  const dragIndex = side === "top" ? Math.max(0, index - 1) : index;
  const startH = (() => {
    const h = state.rowsHeight[dragIndex];
    if (h) return h * 1;
    const row = state.tBody[dragIndex];
    if (row && row.length) {
      const real = row.find((c) => c && c.rows >= 1);
      if (real && real.height) return real.height * 1;
    }
    return 30;
  })();
  state.rulerDragging = {
    type: "row",
    index: dragIndex,
    startClient: side === "top" ? evt.clientY : evt.clientY,
    startValue: startH,
  };
}
let dragMovePending = false;
function rulerDragMove(evt) {
  const d = state.rulerDragging;
  if (!d || !d.type) return;
  if (evt && evt.preventDefault) evt.preventDefault();
  if (dragMovePending) return;
  dragMovePending = true;
  requestAnimationFrame(() => {
    dragMovePending = false;
    if (d.type === "col") {
      const deltaPx = (evt.clientX - d.startClient) / scale.value;
      const base = Math.max(5, Math.round(d.startValue + deltaPx));
      const widthUnit = base / 5;
      state.colsWidth.splice(d.index, 1, widthUnit);
      state.tBody.forEach((_row) => {
        const cell = _row[d.index];
        if (!cell) return;
        cell.width = base;
        let displayWidth = 0;
        for (let i = 0; i < (cell.cols || 1); i += 1)
          displayWidth += (state.colsWidth[d.index + i] || 10) * 5;
        cell.displayWidth = displayWidth;
      });
    } else if (d.type === "row") {
      const deltaPx = (evt.clientY - d.startClient) / scale.value;
      const base = Math.max(10, Math.round(d.startValue + deltaPx));
      state.rowsHeight.splice(d.index, 1, base);
      // 先更新本行所有cell的height
      const row = state.tBody[d.index] || [];
      row.forEach((cell) => {
        if (!cell) return;
        cell.height = base;
      });
      // 再遍历所有cell，重新计算displayHeight，保证合并单元格高度正确
      state.tBody.forEach((rowArr, rowIdx) => {
        rowArr.forEach((cell, colIdx) => {
          if (cell && cell.rows > 1) {
            let displayHeight = 0;
            for (let i = 0; i < cell.rows; i += 1) {
              displayHeight += state.rowsHeight[rowIdx + i] || 30;
            }
            cell.displayHeight = displayHeight;
          } else if (cell && cell.rows === 1) {
            cell.displayHeight = state.rowsHeight[rowIdx] || 30;
          }
        });
      });
    }
  });
}
function rulerDragEnd() {
  if (state.rulerDragging && state.rulerDragging.type) {
    recordEditing();
    state.rulerDragging = {
      type: "",
      index: -1,
      startClient: 0,
      startValue: 0,
    };
  }
}
function hideRulerMenu() {
  if (state.rulerMenu.visible) {
    state.rulerMenu.visible = false;
    clearPreview();
  }
}
function openRulerMenu(type, index, evt) {
  const maxRow = Math.max(0, (state.tBody.length || 0) - 1);
  const maxCol = Math.max(0, ((state.tBody[0] || []).length || 0) - 1);
  const safeIndex =
    type === "row"
      ? Math.max(0, Math.min(index, maxRow))
      : Math.max(0, Math.min(index, maxCol));
  state.rulerMenu = {
    visible: true,
    type,
    index: safeIndex,
    x: evt.clientX,
    y: evt.clientY,
  };
  if (type === "row") {
    const row = safeIndex;
    const sel = [];
    const r = state.tBody[row] || [];
    r.forEach((c, col) => {
      if (c && c.cols && c.rows) sel.push({ row, col });
    });
    state.selectedCells = sel;
  } else if (type === "col") {
    const col = safeIndex;
    const sel = [];
    state.tBody.forEach((r, row) => {
      const c = r[col];
      if (c && c.cols && c.rows) sel.push({ row, col });
    });
    state.selectedCells = sel;
  }
}

function colIndexAtClientX(clientX) {
  const el = colRuler?.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  let x = clientX - rect.left + state.tableContainerScrollLeft;
  if (x < 0) x = 0;
  let acc = 0;
  for (let i = 0; i < maxCols.value; i += 1) {
    acc += getColRulerWidth(i);
    if (x < acc) return i;
  }
  return Math.max(0, maxCols.value - 1);
}
function rowIndexAtClientY(clientY) {
  const el = rowRuler?.value;
  if (!el) return 0;
  const rect = el.getBoundingClientRect();
  let y = clientY - rect.top + state.tableContainerScrollTop;
  if (y < 0) y = 0;
  let acc = 0;
  for (let i = 0; i < state.tBody.length; i += 1) {
    acc += getRowRulerHeight(i);
    if (y < acc) return i;
  }
  return Math.max(0, state.tBody.length - 1);
}
function onColRulerContext(evt) {
  openRulerMenu("col", colIndexAtClientX(evt.clientX), evt);
}
function onRowRulerContext(evt) {
  openRulerMenu("row", state.tBody.length ? rowIndexAtClientY(evt.clientY) : 0, evt);
}

function startRulerSelection(type, index) {
  state.rulerSelecting = { type, anchor: index, current: index };
  updateRulerSelection(index);
}
function updateRulerSelection(current) {
  const { type, anchor } = state.rulerSelecting;
  if (!type || anchor < 0) return;
  const start = Math.min(anchor, current);
  const end = Math.max(anchor, current);
  const sel = [];
  if (type === "col") {
    for (let row = 0; row < state.tBody.length; row += 1) {
      for (let col = start; col <= end; col += 1) {
        const cell = state.tBody[row]?.[col];
        if (cell && cell.cols && cell.rows) sel.push({ row, col });
      }
    }
  } else if (type === "row") {
    for (let row = start; row <= end; row += 1) {
      const r = state.tBody[row] || [];
      r.forEach((cell, col) => {
        if (cell && cell.cols && cell.rows) sel.push({ row, col });
      });
    }
  }
  state.selectedCells = sel;
}
function endRulerSelection() {
  state.rulerSelecting = { type: "", anchor: -1, current: -1 };
}

// document-level handlers for ruler drag-to-select
function rulerSelectMove(evt) {
  const { type } = state.rulerSelecting || {};
  if (!type) return;
  if (type === "col") {
    const idx = colIndexAtClientX(evt.clientX);
    updateRulerSelection(idx);
  } else if (type === "row") {
    const idx = state.tBody.length ? rowIndexAtClientY(evt.clientY) : 0;
    updateRulerSelection(idx);
  }
}
function rulerSelectEnd() {
  if (state.rulerSelecting && state.rulerSelecting.type) {
    endRulerSelection();
  }
}

function onColRulerContainerMouseDown(evt) {
  if (evt.button !== 0) return;
  evt.preventDefault();
  // if clicking whitespace between items, start selection from computed index
  if (
    !(
      evt.target &&
      evt.target.classList &&
      evt.target.classList.contains("col-ruler-item")
    )
  ) {
    startRulerSelection("col", colIndexAtClientX(evt.clientX));
  }
}
function onRowRulerContainerMouseDown(evt) {
  if (evt.button !== 0) return;
  evt.preventDefault();
  if (
    !(
      evt.target &&
      evt.target.classList &&
      evt.target.classList.contains("row-ruler-item")
    )
  ) {
    startRulerSelection("row", state.tBody.length ? rowIndexAtClientY(evt.clientY) : 0);
  }
}
function openCellMenu(row, col, evt) {
  if (props.mode === "render") return; // 在渲染模式下不显示右键菜单

  // keep current multi-selection if the cell is already in it; otherwise select this cell
  const inSelection = (state.selectedCells || []).some(
    (c) => c.row === row && c.col === col
  );
  if (!inSelection) {
    let selectedRow = row;
    let selectedCol = col;
    const cell = state.tBody[row][col];

    // If this is a hidden cell in a merged cell, find the start cell
    if (cell && (cell.cols === 0 || cell.rows === 0)) {
      const startCell = findMergeStartCell({ row, col });
      if (startCell) {
        selectedRow = startCell.row;
        selectedCol = startCell.col;
      }
    }

    state.selectedCells = [{ row: selectedRow, col: selectedCol }];
    state.selectedCell = state.tBody[selectedRow][selectedCol];
    applyCellAttributes();
    state.cellHeight = state.selectedCell.height;
    state.cellWidth = state.selectedCell.width;
  }
  computeMenuMetrics();
  state.rulerMenu = {
    visible: true,
    type: "cell",
    index: -1,
    x: evt.clientX,
    y: evt.clientY,
  };
}
function onRulerAction(type, action) {
  const idx = state.rulerMenu.index;
  state.rulerMenu.visible = false;
  if (type === "row") {
    if (action === "delete") return deleteRowAt(idx);
    if (action === "insertBefore") return insertRowBefore(idx);
    if (action === "insertAfter") return insertRowAfter(idx);
    if (action === "insertBeforeN") return insertRowsN(idx, "before");
    if (action === "insertAfterN") return insertRowsN(idx, "after");
    if (action === "append") return addRow();
  } else if (type === "col") {
    if (action === "delete") return deleteColumnAt(idx);
    if (action === "insertBefore") return insertColumnAt(idx);
    if (action === "insertAfter") return insertColumnAt(idx + 1);
    if (action === "insertBeforeN") return insertColumnsN(idx, "before");
    if (action === "insertAfterN") return insertColumnsN(idx + 1, "after");
    if (action === "append") return addColumn();
  } else if (type === "cell") {
    if (action === "clear") {
      recordEditing();
      (state.selectedCells || []).forEach(({ row, col }) => {
        const cell = state.tBody[row][col];
        if (!cell || !cell.attributes) return;
        // reset all attributes to default values
        cell.attributes = JSON.parse(JSON.stringify(state.defaultCellAttributes));
      });
      return null;
    }
    if (action === "merge") return mergeCells();
    if (action === "split") return splitCell();
    if (action === "alignWidthMax" || action === "alignWidthMin") {
      if (!state.selectedCells.length) return null;
      recordEditing();
      // find involved columns
      const cols = Array.from(new Set(state.selectedCells.map((c) => c.col))).sort(
        (a, b) => a - b
      );
      // use base column widths (unit*5)
      const widths = cols.map((c) => (state.colsWidth[c] || 10) * 5);
      const target =
        action === "alignWidthMax" ? Math.max(...widths) : Math.min(...widths);
      cols.forEach((c) => {
        const unit = Math.max(1, Math.round(target / 5));
        state.colsWidth.splice(c, 1, unit);
        state.tBody.forEach((row) => {
          const cell = row[c];
          if (cell) cell.width = unit * 5;
        });
      });
      recalcAllSizes();
      return null;
    }
    if (action === "alignHeightMax" || action === "alignHeightMin") {
      if (!state.selectedCells.length) return null;
      recordEditing();
      // find involved rows
      const rows = Array.from(new Set(state.selectedCells.map((c) => c.row))).sort(
        (a, b) => a - b
      );
      const heights = rows.map((r) => state.rowsHeight[r] || 30);
      const target =
        action === "alignHeightMax" ? Math.max(...heights) : Math.min(...heights);
      rows.forEach((r) => {
        state.rowsHeight.splice(r, 1, target);
        const row = state.tBody[r] || [];
        row.forEach((cell) => {
          if (cell) cell.height = target;
        });
      });
      recalcAllSizes();
      return null;
    }
    if (action === "copySettings") {
      if (state.selectedCells.length === 1) {
        const { row, col } = state.selectedCells[0];
        const cell = state.tBody[row][col];
        if (cell && cell.attributes) {
          // Deep clone the attributes and remove the id
          const attributesCopy = JSON.parse(JSON.stringify(cell.attributes));
          delete attributesCopy.id;
          state.copiedCellAttributes = attributesCopy;
        }
      }
      return null;
    }
    if (action === "pasteSettings") {
      if (state.copiedCellAttributes && state.selectedCells.length > 0) {
        recordEditing();
        state.selectedCells.forEach(({ row, col }) => {
          const cell = state.tBody[row][col];
          if (cell && cell.attributes) {
            // Apply copied attributes but keep the existing id
            const existingId = cell.attributes.id;
            cell.attributes = JSON.parse(JSON.stringify(state.copiedCellAttributes));
            if (existingId) {
              cell.attributes.id = existingId;
            }
          }
        });
        // Update the UI to reflect changes
        if (state.selectedCells.length === 1) {
          applyCellAttributes();
        }
      }
      return null;
    }
  }
  return null;
}
function deleteRowAt(rowIndex) {
  handleRowCommand({ command: "delete", rowIndex });
}
function insertRowBefore(rowIndex) {
  handleRowCommand({ command: "addBefore", rowIndex });
}
function insertRowAfter(rowIndex) {
  handleRowCommand({ command: "addAfter", rowIndex });
}

async function askPositiveInteger(title = "输入数量", defaultValue = "1") {
  try {
    const { value } = await proxy.$prompt(title, "批量插入", {
      confirmButtonText: "确定",
      cancelButtonText: "取消",
      inputPattern: /^[1-9]\d*$/,
      inputErrorMessage: "请输入正整数",
      inputValue: defaultValue,
    });
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

async function insertRowsN(rowIndex, where = "after") {
  const n = await askPositiveInteger(
    `要在${where === "before" ? "上方" : "下方"}插入几行？`,
    "1"
  );
  if (!n) return;
  recordEditing();
  const rows = [];
  for (let i = 0; i < n; i += 1)
    rows.push(
      where === "before"
        ? handleNewRowCreationBefore(rowIndex)
        : handleNewRowCreationAfter(rowIndex)
    );
  if (where === "before") state.tBody.splice(rowIndex, 0, ...rows);
  else state.tBody.splice(rowIndex + 1, 0, ...rows);
  recalcAllSizes();
}

async function insertColumnsN(colIndex, where = "after") {
  const n = await askPositiveInteger(
    `要在${where === "before" ? "左侧" : "右侧"}插入几列？`,
    "1"
  );
  if (!n) return;
  recordEditing();
  for (let i = 0; i < n; i += 1) {
    insertColumnAt(colIndex + i);
  }
  recalcAllSizes();
}

function _splitMergesAcrossColumn(colIndex) {
  for (let row = 0; row < state.tBody.length; row += 1) {
    const r = state.tBody[row];
    for (let col = 0; col < r.length; col += 1) {
      const cell = r[col];
      if (cell && cell.cols > 1 && cell.rows >= 1) {
        const start = col;
        const end = col + cell.cols - 1;
        if (colIndex >= start && colIndex <= end) {
          splitCell({ row, col });
          break;
        }
      }
    }
  }
}
function insertColumnAt(index) {
  recordEditing();
  const widthUnit = state.colsWidth[index] || state.colsWidth[index - 1] || 10;
  state.colsWidth.splice(index, 0, widthUnit);
  const makeCell = (row) => ({
    cols: 1,
    rows: 1,
    id: index,
    attributes: JSON.parse(JSON.stringify(state.defaultCellAttributes)),
    width: (state.colsWidth[index] || 10) * 5,
    height: row[0] ? row[0].height : 40,
  });
  state.tBody.forEach((row) => {
    row.splice(index, 0, makeCell(row));
  });
  recalcAllSizes();
}
function deleteColumnAt(index) {
  if (index < 0 || index >= (state.colsWidth?.length || 0)) return;
  recordEditing();
  _splitMergesAcrossColumn(index);
  state.colsWidth.splice(index, 1);
  state.tBody.forEach((row) => {
    row.splice(index, 1);
  });
  state.selectedCells = [];
  recalcAllSizes();
}

function undo() {
  if (state.undoStack.length) {
    state.isUndoOrRedo = true;
    state.selectedCells = [];
    const lastState = state.undoStack.pop();
    const nowState = JSON.parse(JSON.stringify(state.tBody));
    state.tBody = lastState;
    applyCellAttributes();
    state.cellHeight = 0;
    state.cellWidth = 0;
    state.redoStack.push(nowState);
  }
}
function redo() {
  if (state.redoStack.length) {
    state.isUndoOrRedo = true;
    state.selectedCells = [];
    const lastState = state.redoStack.pop();
    const nowState = JSON.parse(JSON.stringify(state.tBody));
    state.tBody = lastState;
    applyCellAttributes();
    state.cellHeight = 0;
    state.cellWidth = 0;
    state.undoStack.push(nowState);
  }
}

function handleFileImport(file) {
  const workbook = new ExcelJS.Workbook();
  let tb = [];
  const cellHasbeenMerged = [];
  const rowsH = [];
  const colsW = [];
  // support File/Blob/ArrayBuffer inputs
  const argbToHex = (argb) => {
    if (!argb || typeof argb !== "string") return "";
    // expect AARRGGBB, take RRGGBB
    const s = argb.replace(/^#/, "");
    const hex = s.length === 8 ? s.slice(2) : s.length === 6 ? s : s.padStart(6, "0");
    return `#${hex.toUpperCase()}`;
  };
  const mapAlign = (h) => {
    if (!h) return "left";
    if (h === "center" || h === "centerContinuous") return "center";
    if (h === "right") return "right";
    return "left";
  };
  const mapValign = (v) => {
    if (!v) return "middle";
    if (v === "top") return "top";
    if (v === "bottom") return "bottom";
    return "middle";
  };
  const sideHasBorder = (side) => !!(side && side.style && side.style !== "none");
  const sideWeight = (style) => {
    switch (style) {
      case "thick":
      case "double":
        return 3;
      case "medium":
        return 2;
      case "thin":
      case "dashed":
      case "dotted":
      case "hair":
      default:
        return 1;
    }
  };
  const weightToToken = (w) =>
    w >= 3 ? "thick" : w === 2 ? "medium" : w === 1 ? "thin" : "none";
  const pickBorderColor = (border) => {
    if (!border) return "#000000";
    const order = ["outline", "left", "right", "top", "bottom"];
    for (const key of order) {
      const side = border[key] || border[key === "outline" ? "left" : key];
      if (side && side.color && (side.color.argb || side.color.rgb))
        return argbToHex(side.color.argb || side.color.rgb);
    }
    // fallback any side
    for (const k of ["left", "right", "top", "bottom"]) {
      const s = border[k];
      if (s && s.color && (s.color.argb || s.color.rgb))
        return argbToHex(s.color.argb || s.color.rgb);
    }
    return "#000000";
  };
  const colWidthToPx = (w) => {
    if (!w || !Number.isFinite(w)) return 50;
    // Excel approx conversion: pixels = Truncate(((256*width + Truncate(128/7)) / 256) * 7)
    const px = Math.floor(((w * 256 + Math.floor(128 / 7)) / 256) * 7);
    return Math.max(10, px);
  };
  const pointsToPx = (pt) => {
    if (!pt || !Number.isFinite(pt)) return 20;
    return Math.max(10, Math.round((pt * 96) / 72));
  };
  const load = (buf) =>
    workbook.xlsx.load(buf).then(() => {
      const worksheet = workbook.worksheets[0];
      worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
        const rowItem = [];
        rowsH.push(
          pointsToPx(row.height || worksheet?.properties?.defaultRowHeight || 15)
        );
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const { style } = cell;
          let text = "";
          if (cell.value && cell.value.richText) text = cell.text;
          else if (cell.value && cell.value.toString) text = cell.value.toString();
          const align = mapAlign(style.alignment?.horizontal);
          const valign = mapValign(style.alignment?.vertical);
          const fontBold = !!style.font?.bold;
          const fontItalic = !!style.font?.italic;
          const fontUnderline = !!style.font?.underline;
          const fontSize = String(style.font?.size || 12);
          const fontColor = argbToHex(
            style.font?.color?.argb || style.font?.color?.rgb || "000000"
          );
          // fill
          let bg = "";
          if (
            style.fill &&
            (style.fill.type === "pattern" || style.fill.type === "gradient")
          ) {
            // prefer fgColor when solid/pattern
            const fg = style.fill.fgColor?.argb || style.fill.fgColor?.rgb;
            if (fg) bg = argbToHex(fg);
          }
          // borders
          const b = style.border || {};
          const bt = sideHasBorder(b.top);
          const bb = sideHasBorder(b.bottom);
          const bl = sideHasBorder(b.left);
          const br = sideHasBorder(b.right);
          const maxW = Math.max(
            bt ? sideWeight(b.top.style) : 0,
            bb ? sideWeight(b.bottom.style) : 0,
            bl ? sideWeight(b.left.style) : 0,
            br ? sideWeight(b.right.style) : 0
          );
          const borderToken = maxW > 0 ? weightToToken(maxW) : "none";
          const borderColor = pickBorderColor(b);
          const cellItem = {
            id: colNumber - 1,
            cols: 1,
            rows: 1,
            attributes: {
              text,
              type: "text",
              align,
              valign,
              fontWeight: fontBold ? "bold" : "normal",
              fontStyle: fontItalic ? "italic" : "normal",
              textDecoration: fontUnderline ? "underline" : "none",
              fontSize,
              bgColor: bg,
              color: fontColor,
              borderColor,
              border: borderToken,
              borderTop: bt,
              borderBottom: bb,
              borderLeft: bl,
              borderRight: br,
            },
            width: colWidthToPx(
              cell.column?.width || worksheet?.properties?.defaultColWidth || 10
            ),
            height: rowsH[rowNumber - 1],
          };
          if (cell.isMerged) {
            const { master } = cell;
            if (master && master.address && master.address !== cell.address) {
              cellItem.rows = 0;
              cellItem.cols = 0;
              cellItem.attributes.text = "";
              cellItem.master = { row: master.row, col: master.col };
              cellHasbeenMerged.push({
                row: rowNumber,
                col: colNumber,
                master: { row: master.row, col: master.col },
              });
            }
          }
          rowItem.push(cellItem);
          if (rowNumber === 1) colsW.push(cellItem.width);
        });
        tb.push(rowItem);
      });
      cellHasbeenMerged.forEach((cell) => {
        const { row, col, master } = cell;
        const masterCell = tb[master.row - 1]?.[master.col - 1];
        if (masterCell) {
          masterCell.cols = col - master.col + 1;
          masterCell.rows = row - master.row + 1;
        }
      });
      const maxC = tb.map((row) => row.length).sort((a, b) => b - a)[0];
      tb = tb.filter((e) => e.length);
      tb.forEach((row) => {
        if (row.length < maxC) {
          for (let i = row.length; i < maxC; i += 1) {
            row.push({
              id: i,
              cols: 1,
              rows: 1,
              attributes: {
                text: "",
                type: "text",
                align: "left",
                valign: "middle",
                fontWeight: "normal",
                fontSize: 12,
                bgColor: "",
                color: "#000000",
                borderColor: "#000000",
                border: "thin",
              },
              width: 50,
              height: 20,
            });
          }
        }
      });
      // apply to component
      state.tBody = calcCellsSize(tb.filter((e) => e.length));
      // derive column widths from first row
      if (tb.length && tb[0])
        state.colsWidth = tb[0].map((c) => Math.max(2, Math.round((c.width || 50) / 5)));
      // derive row heights
      state.rowsHeight = rowsH.map((h) => Math.max(10, Math.round(h)));
      nextTick(() => {
        recalcAllSizes();
      });
    });

  if (file instanceof ArrayBuffer) return load(file);
  if (file && typeof file.arrayBuffer === "function") {
    return file.arrayBuffer().then((buf) => load(buf));
  }
  // fallback: try FileReader
  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        load(e.target.result).then(resolve).catch(reject);
      };
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
    } catch (err) {
      reject(err);
    }
  });
}

function onExcelFileChange(uploadFile) {
  const raw = uploadFile?.raw;
  if (!raw) return;
  const name = raw.name || "";
  const ok = /\.(xlsx|xls)$/i.test(name);
  if (!ok) {
    proxy?.$message?.error?.("仅支持 .xlsx/.xls 文件");
    return;
  }
  handleFileImport(raw);
}

function save() {
  // 在保存前，确保所有表单类型的单元格都有ID
  const tableWithIds = ensureFormCellIdsForSave(state.tBody);
  state.tBody = tableWithIds;

  // Push latest table to parent and notify
  console.log(state.tBody);
  try {
    emit("update:modelValue", JSON.parse(JSON.stringify(state.tBody)));
  } catch (_) {
    emit("update:modelValue", state.tBody);
  }
  emit("save", { table: state.tBody, orientation: state.orientation });
}

function onFormDataUpdate(field, value) {
  if (props.mode === "render") {
    console.log(`🔗 Form data update: ${field} = ${value}, ${state.formData[field]}`);
    state.formData[field] = value;
    emit("update:data", field, value);
  }
}

function converImgUrltoBase64(url) {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      canvas.height = img.height;
      canvas.width = img.width;
      ctx.drawImage(img, 0, 0);
      const dataURL = canvas.toDataURL("image/png");
      resolve(dataURL);
    };
    img.onerror = (err) => {
      reject(err);
    };
    img.src = url;
  });
}

function makePDF() {
  const loading = ElLoading.service({ lock: true, text: "Loading" });
  request({
    // 后端 PDF 生成挂在 form 模块（原来调的 /doc/preview 不存在）
    url: "/form/preview",
    method: "post",
    data: { tBody: state.tBody, orientation: state.orientation },
  })
    .then((res) => {
      // res is relative path like 'tmp/<file>.pdf'
      window.open(`${baseUrl}/public/${res}`);
      loading.close();
    })
    .catch((err) => {
      loading.close();
      ElMessage.error(err?.message || "预览失败");
    });
}

function previewRenderMode() {
  console.log("🎬 Starting preview mode initialization");

  // 初始化预览数据 - 只使用表格中实际配置的表单字段
  const formData = {};

  // 遍历表格，收集所有有 id 的单元格作为表单字段
  if (state.tBody && state.tBody.length > 0) {
    console.log("🔍 Scanning table for form fields...");
    state.tBody.forEach((row, rowIndex) => {
      if (row && row.length > 0) {
        row.forEach((cell, colIndex) => {
          if (cell && cell.attributes && cell.attributes.id && cell.attributes.type) {
            // 为不同类型的字段设置默认值
            switch (cell.attributes.type) {
              case "input":
              case "text":
                formData[cell.attributes.id] = cell.attributes.text || "";
                break;
              case "select":
              case "radio":
                formData[cell.attributes.id] = cell.attributes.defaultValue || "";
                break;
              case "checkbox":
                formData[cell.attributes.id] = cell.attributes.defaultValue
                  ? [cell.attributes.defaultValue]
                  : [];
                break;
              case "date":
              case "datetime":
                formData[cell.attributes.id] = cell.attributes.defaultValue || null;
                break;
              default:
                formData[cell.attributes.id] = "";
            }
          }
        });
      }
    });
  }

  console.log("✅ Preview data initialized:", formData);
  previewFormData.value = formData;
  previewFormConfig.value = null; // 可以根据需要设置表单配置

  // 打开预览对话框
  previewDialogVisible.value = true;
}

function closePreview() {
  previewDialogVisible.value = false;
}

// 全屏相关方法
function toggleFullscreen() {
  if (!isFullscreen.value) {
    enterFullscreen();
  } else {
    exitFullscreen();
  }
}

function enterFullscreen() {
  const element = document.documentElement;
  if (element.requestFullscreen) {
    element.requestFullscreen();
  } else if (element.mozRequestFullScreen) {
    element.mozRequestFullScreen();
  } else if (element.webkitRequestFullscreen) {
    element.webkitRequestFullscreen();
  } else if (element.msRequestFullscreen) {
    element.msRequestFullscreen();
  }
}

function exitFullscreen() {
  if (document.exitFullscreen) {
    document.exitFullscreen();
  } else if (document.mozCancelFullScreen) {
    document.mozCancelFullScreen();
  } else if (document.webkitExitFullscreen) {
    document.webkitExitFullscreen();
  } else if (document.msExitFullscreen) {
    document.msExitFullscreen();
  }
}

function handleFullscreenChange() {
  isFullscreen.value = !!(
    document.fullscreenElement ||
    document.mozFullScreenElement ||
    document.webkitFullscreenElement ||
    document.msFullscreenElement
  );
}

function calcRowsHeight() {
  const arr = [];
  state.tBody.forEach((row, rowIndex) => {
    let cellIndex = 0;
    let cell = row[0];
    if (cell.rows !== 1) {
      const _cellIndex = row.findIndex((e) => e.rows === 1);
      if (_cellIndex > -1) {
        cellIndex = _cellIndex;
        cell = row[cellIndex];
      } else {
        arr.push(cell.height);
        return;
      }
    }
    const cellComp = proxy?.$refs?.[`row-${rowIndex}-col-${cellIndex}`];
    // 兼容ref为数组或单个
    const el = Array.isArray(cellComp) ? cellComp[0] : cellComp;
    if (el && el.cellTd && el.cellTd instanceof HTMLElement) {
      const rectH = el.cellTd.getBoundingClientRect().height;
      const baseH = Math.max(10, rectH / scale.value);
      if (baseH > cell.height) {
        arr.push(baseH);
        cell.height = baseH;
      } else {
        arr.push(cell.height);
      }
    } else {
      console.log("Element not found");
      console.log(proxy?.$refs);
      arr.push(cell.height);
    }
  });
  state.rowsHeight = arr;
}

// lifecycle
let resizeObserver;
onMounted(() => {
  // 监听表格容器尺寸变化，自动刷新行高，保证ruler同步
  const tableContainer = document.getElementById("table-container");
  if (tableContainer && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      calcRowsHeight();
    });
    resizeObserver.observe(tableContainer);
  }
  state.dict = Array.isArray(props.dictProp) ? props.dictProp : [];
  state.fields = Array.isArray(props.fields) ? props.fields : [];
  state.orientation = props.orientationProp || "portrait";
  if (Array.isArray(props.modelValue) && props.modelValue.length) {
    try {
      const table = calcCellsSize(JSON.parse(JSON.stringify(props.modelValue)));
      // 不在加载时即时生成ID，只在保存时生成
      state.tBody = table;
      const cw = [];
      if (table.length && table[0])
        table[0].forEach((cell) => cw.push((cell.width || 50) / 5));
      state.colsWidth = cw.length ? cw : new Array(24).fill(10);
    } catch (e) {
      // initEmptyTable(12, 24);
      state.undoStack = [];
    }
  } else {
    // initEmptyTable(12, 24);
    state.undoStack = [];
  }
  hotkeys.filter = (event) => {
    const target = event.target || event.srcElement;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : "";
    const editable =
      target &&
      (target.isContentEditable ||
        tag === "input" ||
        tag === "textarea" ||
        tag === "select");
    return !editable;
  };
  hotkeys("ctrl+z,command+z", () => {
    undo();
  });
  hotkeys("ctrl+shift+z,command+shift+z", () => {
    redo();
  });
  hotkeys("ctrl+m,command+m", () => {
    if (state.selectedCells.length > 1) mergeCells();
    else if (state.selectedCells.length === 1) splitCell();
  });
  hotkeys("ctrl+c, command+c", (event) => {
    event.preventDefault();
    if (props.mode === "render") return;
    if (state.selectedCells.length === 1) {
      const { row, col } = state.selectedCells[0];
      const cell = state.tBody[row][col];
      if (cell && cell.attributes) {
        // Deep clone the attributes and remove the id
        const attributesCopy = JSON.parse(JSON.stringify(cell.attributes));
        delete attributesCopy.id;
        state.copiedCellAttributes = attributesCopy;
        console.log("copy ok");
        ElMessage.success("单元格设置已复制 (Ctrl+C)");
      }
    }
  });

  hotkeys("ctrl+v, command+v", (event) => {
    event.preventDefault();
    if (props.mode === "render") return;
    if (state.copiedCellAttributes && state.selectedCells.length > 0) {
      recordEditing();
      state.selectedCells.forEach(({ row, col }) => {
        const cell = state.tBody[row][col];
        if (cell && cell.attributes) {
          // Apply copied attributes but keep the existing id
          const existingId = cell.attributes.id;
          cell.attributes = JSON.parse(JSON.stringify(state.copiedCellAttributes));
          if (existingId) {
            cell.attributes.id = existingId;
          }
        }
      });
      // Update the UI to reflect changes
      if (state.selectedCells.length === 1) {
        applyCellAttributes();
      }
      ElMessage.success(`已粘贴到 ${state.selectedCells.length} 个单元格 (Ctrl+V)`);
    }
  });
  let timer = null;
  // 复用外部已声明的 tableContainer
  tableContainer.addEventListener(
    "scroll",
    () => {
      if (rowRuler?.value) rowRuler.value.scrollTop = tableContainer.scrollTop;
      if (colRuler?.value) colRuler.value.scrollLeft = tableContainer.scrollLeft;
      state.tableContainerScrollLeft = tableContainer.scrollLeft;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        state.tableContainerScrollTop = tableContainer.scrollTop;
      }, 100);
    },
    { passive: true }
  );
  document.addEventListener("click", hideRulerMenu, { capture: true });
  document.addEventListener("mousemove", rulerDragMove, { passive: false });
  document.addEventListener("mouseup", rulerDragEnd);
  // ruler selection drag
  document.addEventListener("mousemove", rulerSelectMove, { passive: true });
  document.addEventListener("mouseup", rulerSelectEnd);
  // 全屏事件监听
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  document.addEventListener("mozfullscreenchange", handleFullscreenChange);
  document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
  document.addEventListener("MSFullscreenChange", handleFullscreenChange);
  rebuildSelectionSet();
});

onBeforeUnmount(() => {
  document.removeEventListener("click", hideRulerMenu, { capture: true });
  document.removeEventListener("mousemove", rulerDragMove);
  document.removeEventListener("mouseup", rulerDragEnd);
  document.removeEventListener("mousemove", rulerSelectMove);
  document.removeEventListener("mouseup", rulerSelectEnd);
  // 移除全屏事件监听
  document.removeEventListener("fullscreenchange", handleFullscreenChange);
  document.removeEventListener("mozfullscreenchange", handleFullscreenChange);
  document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
  document.removeEventListener("MSFullscreenChange", handleFullscreenChange);
  resizeObserver.disconnect();
});

// watchers
let watchRecalcScheduled = false;
watch(
  () => state.tBody,
  () => {
    // throttle heavy recalcs & emissions to one per frame
    if (!watchRecalcScheduled) {
      watchRecalcScheduled = true;
      requestAnimationFrame(() => {
        watchRecalcScheduled = false;
        if (state.tBody.length) {
          calcRowsHeight();
          state.colsWidth = state.tBody[0].map((e) => e.width / 5);
        }
        try {
          emit("update:modelValue", JSON.parse(JSON.stringify(state.tBody)));
        } catch (_) {
          emit("update:modelValue", state.tBody);
        }
      });
    }
  },
  { deep: true }
);

watch(
  () => props.dictProp,
  (val) => {
    state.dict = Array.isArray(val) ? val : [];
  },
  { deep: true }
);

watch(
  () => props.fields,
  (val) => {
    // 处理字段列表变化，用于表单设计时的字段选择
    state.fields = Array.isArray(val) ? val : [];
    console.log("Fields updated in JbExcel:", state.fields);
  },
  { deep: true }
);

watch(
  () => props.modelValue,
  (val) => {
    // 如果父组件传入空数组或null，保持当前表格或按需初始化默认表格
    if (!Array.isArray(val) || val.length === 0) {
      if (!state.tBody || state.tBody.length === 0) {
        // initEmptyTable(4, 12);
        state.undoStack = [];
      }
      return;
    }
    try {
      const incoming = JSON.stringify(val || []);
      const current = JSON.stringify(state.tBody || []);
      if (incoming !== current) {
        const table = calcCellsSize(JSON.parse(incoming || "[]"));
        // 不在加载时即时生成ID，只在保存时生成
        state.tBody = table;
        const cw = [];
        if (table.length && table[0])
          table[0].forEach((cell) => cw.push((cell.width || 50) / 5));
        state.colsWidth = cw.length ? cw : state.colsWidth;
      }
    } catch (e) {
      /* ignore */
    }
  },
  { deep: true }
);

watch(
  () => state.redoStack,
  () => {
    if (state.redoStack.length > 30) state.redoStack.shift();
  }
);
watch(
  () => state.undoStack,
  () => {
    if (state.undoStack.length > 30) state.undoStack.shift();
  }
);
watch(
  () => state.selectedCells,
  () => {
    rebuildSelectionSet();
    // keep right panel in sync with current selection
    applyCellAttributes();
    if (state.selectedCells.length === 1) {
      let { row, col } = state.selectedCells[0];
      const cell = state.tBody[row][col];

      // If this is a hidden cell in a merged cell, find the start cell
      if (cell && (cell.cols === 0 || cell.rows === 0)) {
        const startCell = findMergeStartCell({ row, col });
        if (startCell) {
          row = startCell.row;
          col = startCell.col;
          // Update selectedCells to point to the start cell
          state.selectedCells = [{ row, col }];
        }
      }

      state.selectedCell = state.tBody[row][col];
      state.cellHeight = state.selectedCell.height;
      state.cellWidth = state.selectedCell.width;
    } else {
      state.cellHeight = 0;
      state.cellWidth = 0;
    }
  },
  { deep: true }
);

watch(
  () => props.data,
  (val) => {
    if (props.mode === "render" && val) {
      // 在渲染模式下，更新内部的表单数据副本
      state.formData = { ...val };
    }
  },
  { deep: true, immediate: true }
);

// 监听宽度变化，在渲染模式下重新计算布局
watch(
  () => props.width,
  (newWidth) => {
    if (props.mode === "render" && newWidth) {
      // 当宽度变化时，强制重新计算布局
      nextTick(() => {
        const tableContainer = document.getElementById("table-container");
        if (tableContainer) {
          // 触发重绘
          tableContainer.style.display = "none";
          void tableContainer.offsetHeight; // 读一下触发强制重绘
          tableContainer.style.display = "";
        }
      });
    }
  }
);

// expose to template (auto in <script setup>)
// expose to template (auto in <script setup>)

// 提供方法用于外部获取当前表格数据
function getCurrentTableData() {
  // 在返回数据前确保所有表单单元格都有ID
  const tableWithIds = ensureFormCellIdsForSave(JSON.parse(JSON.stringify(state.tBody)));
  return tableWithIds;
}

defineExpose({
  getCurrentTableData,
});
</script>

<style lang="less" scoped>
.center {
  text-align: center;
}

.jb-excel {
  display: flex;
  width: 100%;
  height: 100%;

  /* global icon helpers */
  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
  }

  .svg-icon {
    width: 16px;
    height: 16px;
    color: inherit;
    fill: currentColor;
    flex: none;
  }

  .main {
    flex: 1;
    display: flex;
    flex-direction: column;
    height: 100%;
    position: relative;
    width: calc(100% - 330px);

    &.render-mode {
      width: 100% !important;
      /* 渲染模式下占满整个宽度 */
      max-width: v-bind('props.width ? `${props.width}px` : "none"');
      /* 支持自定义宽度 */
    }

    .buttons {
      display: flex;
      align-items: center;
      padding: 4px 10px;

      // height: 50px;
      div {
        flex: none;
      }

      .spacer {
        flex: 1;
      }
    }

    .import {
      position: absolute;
      width: 30px;
      height: 26px;
      top: 60px;
      left: 0;
      background: #f5f5f5;
      border-left: 1px solid #e8e8e8;
      text-align: center;
      cursor: pointer;
    }

    .toolbar {
      position: absolute;
      top: 0;
      left: 0px;
      right: 0;
      height: 50px;
      background: #f5f5f5;
      border-bottom: 1px solid #e8e8e8;
      overflow: hidden;
    }

    .toolbar-content {
      display: flex;
      align-items: center;
      padding: 0 8px;
      gap: 8px;
      height: 100%;
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: thin;
      scrollbar-color: #ccc transparent;

      &::-webkit-scrollbar {
        height: 4px;
      }

      &::-webkit-scrollbar-track {
        background: transparent;
      }

      &::-webkit-scrollbar-thumb {
        background: #ccc;
        border-radius: 2px;
      }

      &::-webkit-scrollbar-thumb:hover {
        background: #999;
      }
    }

    .toolbar-group {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;

      // 自定义按钮样式
      .custom-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 6px 12px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        position: relative;
        overflow: hidden;
        user-select: none;
        outline: none;

        .btn-icon {
          width: 14px;
          height: 14px;
          flex-shrink: 0;
        }

        // 按钮类型样式
        &.primary {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: #fff;
          box-shadow: 0 2px 8px rgba(102, 126, 234, 0.3);

          &:hover:not(:disabled) {
            background: linear-gradient(135deg, #5a6fd8 0%, #6a4190 100%);
            box-shadow: 0 4px 16px rgba(102, 126, 234, 0.4);
          }

          &:active:not(:disabled) {
            box-shadow: 0 2px 8px rgba(102, 126, 234, 0.3);
          }
        }

        &.success {
          background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
          color: #fff;
          box-shadow: 0 2px 8px rgba(79, 172, 254, 0.3);

          &:hover:not(:disabled) {
            background: linear-gradient(135deg, #3d9be6 0%, #00e0e6 100%);
            box-shadow: 0 4px 16px rgba(79, 172, 254, 0.4);
          }

          &:active:not(:disabled) {
            box-shadow: 0 2px 8px rgba(79, 172, 254, 0.3);
          }
        }

        &.info {
          background: linear-gradient(135deg, #a8edea 0%, #fed6e3 100%);
          color: #2c3e50;
          box-shadow: 0 2px 8px rgba(168, 237, 234, 0.3);

          &:hover:not(:disabled) {
            background: linear-gradient(135deg, #96d8d6 0%, #ebb8c9 100%);
            box-shadow: 0 4px 16px rgba(168, 237, 234, 0.4);
          }

          &:active:not(:disabled) {
            box-shadow: 0 2px 8px rgba(168, 237, 234, 0.3);
          }
        }

        &.warning {
          background: linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%);
          color: #2c3e50;
          box-shadow: 0 2px 8px rgba(255, 236, 210, 0.3);

          &:hover:not(:disabled) {
            background: linear-gradient(135deg, #e6d4b8 0%, #e2a68d 100%);
            box-shadow: 0 4px 16px rgba(255, 236, 210, 0.4);
          }

          &:active:not(:disabled) {
            box-shadow: 0 2px 8px rgba(255, 236, 210, 0.3);
          }
        }

        // 禁用状态
        &:disabled {
          cursor: not-allowed;
          transform: none !important;
          box-shadow: none !important;
          background: #c0c0c0 !important;
        }

        // 聚焦状态
        &:focus-visible {
          outline: 2px solid #409eff;
          outline-offset: 2px;
        }
      }
    }

    .toolbar-label {
      font-size: 12px;
      color: #495057;
      white-space: nowrap;
      flex-shrink: 0;
      font-weight: 600;
      margin-right: 4px;
      letter-spacing: 0.025em;
      line-height: 32px;
      display: flex;
      align-items: center;
    }

    .zoom-value {
      font-size: 12px;
      color: #2c3e50;
      width: 45px;
      text-align: center;
      font-weight: 600;
      background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
      padding: 4px 8px;
      border-radius: 4px;
      border: 1px solid #dee2e6;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-left: 10px;
    }

    .spacer {
      flex: 1;
      min-width: 20px;
    }

    .row-ruler {
      display: flex;
      flex-direction: column;
      position: absolute;
      top: 76px;
      left: 0;
      width: 30px;
      height: calc(100% - 76px);
      overflow: hidden;
      background-color: #f5f5f5;

      &-item {
        overflow: hidden;
        background-color: #f5f5f5;
        height: 20px;
        /* center the label both vertically and horizontally */
        display: grid;
        place-items: center;
        line-height: 1;
        text-align: center;
        border: 1px solid #e8e8e8;
        border-right: none;
        flex: none;
        border-collapse: collapse;
        cursor: default;
        user-select: none;
        position: relative;

        &.preview {
          background-color: #e8f0ff;
        }
      }

      .ruler-input {
        width: 100%;
        height: 100%;
        border: none;
        outline: none;
        text-align: center;
        /* when editing, let the input fill the ruler cell */
        align-self: stretch;
        justify-self: stretch;
      }

      .ruler-handle-row {
        position: absolute;
        left: 0;
        width: 100%;
        height: 2px;
        z-index: 2;

        &.top {
          top: 0;
          cursor: row-resize;
        }

        &.bottom {
          bottom: 0;
          cursor: row-resize;
        }
      }
    }

    .excel-upload {
      position: absolute;
      width: 30px;
      height: 26px;
      top: 50px;
      left: 0;
      background: #f5f5f5;
      border-left: 1px solid #e8e8e8;
      text-align: center;
      cursor: pointer;

      .svg-icon {
        margin-top: 6px;
      }
    }

    .col-ruler {
      position: absolute;
      top: 50px;
      left: 30px;
      width: calc(100% - 30px);
      height: 26px;
      overflow: hidden;
      background-color: #f5f5f5;
      padding-right: 10px;

      &-container {
        display: flex;
      }

      &-item {
        overflow: hidden;
        width: 20px;
        /* robust centering of label */
        display: grid;
        place-items: center;
        text-align: center;
        border: 1px solid #e8e8e8;
        border-top: none;
        flex: none;
        border-collapse: collapse;
        height: 100%;
        cursor: default;
        user-select: none;
        position: relative;

        &.preview {
          background-color: #e8f0ff;
        }
      }

      .ruler-input {
        width: 100%;
        height: 26px;
        border: none;
        outline: none;
        text-align: center;
      }

      /* ensure static label centers identically */
      &-item > span {
        display: inline-block;
        line-height: 26px;
        /* match ruler height for perfect vertical centering */
      }

      .ruler-handle-col {
        position: absolute;
        top: 0;
        height: 100%;
        width: 6px;
        z-index: 2;

        &.left {
          left: 0;
          cursor: col-resize;
        }

        &.right {
          right: 0;
          cursor: col-resize;
        }
      }
    }

    .table {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      /* allow flex child to shrink and enable proper scrolling */
      overflow: auto;
      /* place table body below the 26px-high col-ruler (top:50px toolbar + 26px ruler) */
      margin: 76px 0 0 30px;

      &::-webkit-scrollbar {
        width: 6px;
        height: 6px;
      }

      &::-webkit-scrollbar-thumb {
        width: 6px;
        background-color: #999;
        border-radius: 10px;
        cursor: pointer;
      }

      &-canvas {
        position: relative;
        transform-origin: 0 0;
      }

      .add-row {
        bottom: 0;
        left: 50%;
        transform: translateX(calc(-50% - 15px));
        width: 60px;
        height: 20px;
        border-radius: 5px;
        background: #fff;
        text-align: center;
        line-height: 20px;
      }

      table,
      td,
      th {
        border: 1px solid transparent;
        border-collapse: collapse;
      }

      // row styles intentionally inherit defaults; no hover button

      td {
        padding: 0;
        position: relative;
        box-sizing: border-box;

        // min-width: 50px;
        &:hover {
          .options {
            display: block;
          }

          .delete-row {
            display: flex;
          }
        }

        span {
          user-select: none;
        }

        img {
          max-width: 100%;
          max-height: 100%;
          object-fit: contain;
        }

        .cell-form {
          padding: 0;
          box-sizing: border-box;

          .el-input,
          .el-select,
          .el-date-editor {
            width: 100%;
          }

          span,
          input,
          textarea,
          .cell-content {
            margin: 2px 4px;
          }
        }
      }

      .selected {
        background-color: #6eb7ff69 !important;
      }

      .preview {
        box-shadow: inset 0 0 0 2px #409eff;
      }

      #table {
        transform-origin: 0 0;
        border-right: none;
        table-layout: fixed;
        /* 确保表格布局固定，使用指定的列宽 */
      }

      .header {
        text-align: center;
        font-size: 25px;
        text-decoration: underline;
        color: #ffaa00;
      }

      .cell_placeholder {
        &:hover {
          background: #f0f2f5 !important;
          user-select: none;
        }
      }
    }

    .a4-divider {
      width: 1px;
      height: calc(100% - 50px);
      border-right: 1px dashed #409eff;
      position: absolute;
      top: 50px;
      left: 600px;
      z-index: 9;

      &-hint {
        position: absolute;
        top: 6px;
        width: 30px;
        text-align: center;
        left: 50%;
        transform: translate(-50%, -50%);
        color: #909399;
        font-size: 12px;
        transition: all 0.3s;
      }
    }
  }

  .side {
    margin-left: 30px;
    width: 300px;
    flex: none;
    height: 100%;
    overflow: auto;
    /* allow scrolling to prevent clipping */
    background: #fff;
    padding: 10px 16px;

    /* compact option editor actions */
    :deep(.opt-suffix) {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    :deep(.suffix-btn) {
      padding: 0;
      min-width: auto;
      width: 20px;
      height: 20px;
      line-height: 20px;
    }

    .el-input-group__prepend {
      padding: 0 6px;
    }

    .expression-input {
      .el-input__inner {
        padding: 0 10px;
      }
    }

    .el-input-number.is-controls-right .el-input__inner {
      padding-left: 5px;
      padding-right: 30px;
    }

    .option-row {
      padding-bottom: 6px;
      border-bottom: 1px solid #e8e8e8;
    }
  }

  /* ruler context menu */
  .ruler-menu {
    position: fixed;
    z-index: 2000;
    min-width: 160px;
    background: #fff;
    border: 1px solid #e8e8e8;
    border-radius: 4px;
    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
    padding: 4px 0;

    .menu-item {
      padding: 6px 12px;
      font-size: 12px;
      color: #333;
      cursor: pointer;

      &:hover {
        background: #f5f7fa;
      }

      &.danger {
        color: #d93026;
      }

      &.disabled {
        color: #bbb;
        cursor: not-allowed;
        pointer-events: none;
      }

      .shortcut-hint {
        float: right;
        color: #999;
        font-size: 11px;
        font-weight: normal;
        margin-left: 8px;
      }
    }

    .menu-sep {
      margin: 4px 0;
      height: 1px;
      background: #f0f0f0;
    }
  }
}

// table class
.align-left {
  text-align: left !important;
}

.align-center {
  text-align: center !important;
}

.align-right {
  text-align: right !important;
}

.valign-top {
  vertical-align: top !important;
}

.valign-middle {
  vertical-align: middle !important;
}

.valign-bottom {
  vertical-align: bottom !important;
}

.bold {
  font-weight: bold !important;
}

.italic {
  font-style: italic !important;
}

.underline {
  text-decoration: underline !important;
}

.border-none {
  border: none !important;
}

.border-thin {
  border: 1px solid !important;
}

.border-medium {
  border: 2px solid !important;
}

.border-thick {
  border: 3px solid !important;
}

.border-top {
  border-top: 1px solid;

  &-none {
    border-top: none;
  }
}

.border-right {
  border-right: 1px solid;

  &-none {
    border-right: none;
  }
}

.border-bottom {
  border-bottom: 1px solid;

  &-none {
    border-bottom: none;
  }
}

.border-left {
  border-left: 1px solid;

  &-none {
    border-left: none;
  }
}

// Selection rectangle styles
.selection-rect {
  position: absolute;
  border: 2px solid #409eff;
  background-color: rgba(64, 158, 255, 0.1);
  pointer-events: none;
  z-index: 10;
  border-radius: 2px;
}

/* 渲染模式样式 */
.render-mode {
  cursor: default !important;

  .table {
    margin: 0 !important;
    width: 100% !important;
    overflow: visible !important;
    min-width: 0;
    /* 允许缩小到最小宽度 */
  }

  .table-canvas {
    transform: none !important;
    /* 移除缩放，让表格自适应 */
    width: 100% !important;
    min-width: 0;
    /* 允许缩小 */
  }

  #table {
    width: 100% !important;
    min-width: 0;
    /* 允许表格缩小 */
  }

  /* 确保单元格能够自适应 */
  td {
    word-wrap: break-word;
    overflow-wrap: break-word;
    min-width: 0;
    max-width: none;
  }

  /* 表单控件自适应 */
  .cell-form {
    width: 100%;
    min-width: 0;

    .el-input,
    .el-select,
    .el-date-editor {
      width: 100% !important;
      min-width: 0;
    }
  }
}

.render-mode td {
  cursor: default !important;
}

.render-mode .cell:hover {
  background-color: transparent !important;
}

.render-mode .cell-form {
  margin: 0;
}

.render-mode .cell-form .el-input__inner,
.render-mode .cell-form .el-select__input,
.render-mode .cell-form .el-date-picker__editor {
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-size: 12px;
}

/* 全屏模式样式 */
:fullscreen .jb-excel {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: #fff;
}

:fullscreen .jb-excel .main {
  width: 100% !important;
  height: 100% !important;
}

:fullscreen .jb-excel .table {
  height: calc(100vh - 76px) !important;
  margin-top: 76px !important;
}

:fullscreen .jb-excel .toolbar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  width: 100%;

  z-index: 10000;
  height: 50px;
}

/* Firefox 全屏样式 */
:-moz-full-screen .jb-excel {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: #fff;
}

:-moz-full-screen .jb-excel .main {
  width: 100% !important;
  height: 100% !important;
}

:-moz-full-screen .jb-excel .table {
  height: calc(100vh - 76px) !important;
  margin-top: 76px !important;
}

:-moz-full-screen .jb-excel .toolbar {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;

  height: 50px;
}

/* Webkit 全屏样式 */
:-webkit-full-screen .jb-excel {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 9;
  background: #fff;
}

:-webkit-full-screen .jb-excel .main {
  width: 100% !important;
  height: 100% !important;
}

:-webkit-full-screen .jb-excel .table {
  height: calc(100vh - 76px) !important;
  margin-top: 76px !important;
}

:-webkit-full-screen .jb-excel .toolbar {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 50px;
}

/* IE/Edge 全屏样式 */
:-ms-fullscreen .jb-excel {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: #fff;
}

:-ms-fullscreen .jb-excel .main {
  width: 100% !important;
  height: 100% !important;
}

:-ms-fullscreen .jb-excel .table {
  height: calc(100vh - 76px) !important;
  margin-top: 76px !important;
}

:-ms-fullscreen .jb-excel .toolbar {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  z-index: 10000;
  height: 50px;
}

.preview-container .table {
  margin: 0 !important;
  padding: 0;
  border: none;
}

/* 数据预览样式 */
.data-preview-content {
  background-color: #f8f9fa;
  border-radius: 6px;
  padding: 16px;
}

.data-json-viewer {
  background-color: #ffffff;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  padding: 12px;
  max-height: 300px;
  overflow-y: auto;
}

.json-display {
  font-family: "Monaco", "Menlo", "Ubuntu Mono", monospace;
  font-size: 12px;
  line-height: 1.5;
  color: #303133;
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
}

.data-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-start;
}

.field-info-content {
  background-color: #f8f9fa;
  border-radius: 6px;
  padding: 16px;
}

.text-gray {
  color: #909399;
}

.data-preview-section .el-collapse-item__header {
  background-color: #f0f9ff;
  border: 1px solid #b3e5fc;
  border-radius: 4px;
  margin-bottom: 8px;
}

.data-preview-section .el-collapse-item__wrap {
  border: 1px solid #b3e5fc;
  border-top: none;
  border-radius: 0 0 4px 4px;
}

.preview-container {
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: 400px;
}

.data-preview-section {
  flex: 0 0 auto;
  max-height: 40vh;
  overflow-y: auto;
}
</style>
