
(() => {
  const data = JSON.parse(document.getElementById('network-data').textContent);
  const sizeSelect = document.getElementById('size-select');
  const colorSelect = document.getElementById('color-select');
  const legendBox = document.getElementById('legend');
  const infoBox = document.getElementById('selected-info');

  // 和諧的三大主題配色
  const GROUP_1_COLOR = '#4facfe'; // 大阿爾克那 - 柔和天藍
  const GROUP_2_COLOR = '#ff9f43'; // 埃及九榮神 - 溫暖琥珀橙
  const GROUP_3_COLOR = '#10ac84'; // 格調灰綠

  const COLOR_PALETTE = [
    GROUP_1_COLOR, GROUP_2_COLOR, GROUP_3_COLOR, '#ee5253', '#0abde3',
    '#10ac84', '#ff9f43', '#576574', '#9b59b6', '#34495e'
  ];

  // 動態填入下拉選單
  data.numericColumns.forEach(col => {
    const opt = document.createElement('option');
    opt.value = col;
    opt.textContent = col;
    sizeSelect.appendChild(opt);
  });

  data.colorColumns.forEach(col => {
    const opt = document.createElement('option');
    opt.value = col;
    opt.textContent = col;
    colorSelect.appendChild(opt);
  });

  // 初始化 vis-network 資料集
  const nodes = new vis.DataSet([]);
  const edges = new vis.DataSet(data.edges.map(e => ({
    from: e.from,
    to: e.to,
    width: 1.2,
    color: { color: 'rgba(68, 68, 72, 0.4)', hover: 'rgba(68, 68, 72, 0.4)', highlight: 'rgba(68, 68, 72, 0.4)' }
  })));

  const container = document.getElementById('network-container');
  const networkData = { nodes, edges };

  const options = {
    physics: {
      enabled: true,
      solver: 'forceAtlas2Based',
      forceAtlas2Based: {
        gravitationalConstant: -50,
        centralGravity: 0.01,
        springLength: 100,
        springConstant: 0.08,
        damping: 0.4,
        avoidOverlap: 1.0
      }
    },
    interaction: {
      hover: true,
      tooltipDelay: 200
    },
    nodes: {
      shape: 'dot',
      borderWidth: 1.5,
      font: {
        size: 11,
        color: '#a1a1a6',
        face: 'system-ui, sans-serif',
        strokeWidth: 2,
        strokeColor: '#111111'
      }
    },
    edges: {
      smooth: { type: 'continuous' }
    }
  };

  const network = new vis.Network(container, networkData, options);

  // 當物理引擎排版穩定後，將其鎖定以保持畫面清爽
  network.once('stabilizationIterationsDone', () => {
    network.setOptions({ physics: { enabled: false } });
  });

  // 套用大小變更邏輯
  function applySizes(metric) {
    let minVal = Infinity, maxVal = -Infinity;
    data.nodes.forEach(node => {
      const val = Number(node.attributes[metric]) || 0;
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    });
    const range = maxVal - minVal;

    data.nodes.forEach(node => {
      const val = Number(node.attributes[metric]) || 0;
      let norm = range === 0 ? 0.5 : (val - minVal) / range;
      node.size = 25 + (norm * 30); // 預設圓圈大小縮小一圈 (原本 38~78, 改為 25~55)
    });
  }

  function applyColors(attr) {
    const values = data.nodes.map(n => n.attributes[attr]);
    const uniqueValues = [...new Set(values)].filter(v => v !== null && v !== undefined && v !== '');
    const isNumeric = data.numericColumns.includes(attr);

    let colorMapping = {};
    let legendItems = [];

    if (isNumeric) {
      // 數值型：使用連續冷暖藍橙漸層
      let minVal = Infinity, maxVal = -Infinity;
      values.forEach(v => {
        const val = Number(v) || 0;
        if (val < minVal) minVal = val;
        if (val > maxVal) maxVal = val;
      });
      const range = maxVal - minVal;

      data.nodes.forEach(node => {
        const val = Number(node.attributes[attr]) || 0;
        let ratio = range === 0 ? 0.5 : (val - minVal) / range;
        // 藍 (0.3) -> 橙黃 (1.0) 漸層差
        node.color = {
          background: `rgba(${Math.round(79 + ratio * 176)}, ${Math.round(172 - ratio * 13)}, ${Math.round(254 - ratio * 187)}, 0.95)`,
          border: '#ffffff'
        };
      });

      legendItems = [
        { name: `最高值 (${maxVal.toFixed(3)})`, color: GROUP_2_COLOR },
        { name: `最低值 (${minVal.toFixed(3)})`, color: GROUP_1_COLOR }
      ];
    } else {
      // 類別型：配給調和調色盤
      uniqueValues.forEach((val, idx) => {
        colorMapping[val] = COLOR_PALETTE[idx % COLOR_PALETTE.length];
      });

      data.nodes.forEach(node => {
        const val = node.attributes[attr];
        const color = val ? colorMapping[val] : '#576574';
        node.color = {
          background: color,
          border: '#ffffff'
        };
      });

      legendItems = uniqueValues.map(val => ({
        name: val,
        color: colorMapping[val]
      }));
    }

    // 更新側邊欄圖例
    legendBox.innerHTML = '';
    legendItems.forEach(item => {
      const row = document.createElement('div');
      row.className = 'legend-item';
      row.innerHTML = `<span class="legend-color" style="background: ${item.color}"></span><span>${item.name}</span>`;
      legendBox.appendChild(row);
    });
  }

  // 更新節點並畫到畫面上
  function updateVisualization() {
    const sizeAttr = sizeSelect.value;
    const colorAttr = colorSelect.value;

    applySizes(sizeAttr);
    applyColors(colorAttr);

    nodes.clear();
    nodes.add(data.nodes.map(n => ({
      id: n.id,
      label: n.label,
      size: n.size,
      color: n.color,
      font: { color: '#a1a1a6' }
    })));

    // 重置選取/懸停狀態
    highlightFocus(null);
  }

  // 共用變更樣式邏輯 (懸停 & 點擊選取)
  function highlightFocus(focusedId) { 
    if (!focusedId) {
      // 重設為全部亮起，恢復預設文字與連線
      data.nodes.forEach(node => {
        nodes.update({
          id: node.id,
          color: node.color,
          font: { color: '#a1a1a6' }
        });
      });
      edges.getIds().forEach(id => {
        edges.update({ id: id, color: { color: 'rgba(68, 68, 72, 0.4)' } });
      });
      return;
    }

    const connectedNodes = new Set([focusedId]);
    const targetEdges = [];

    data.edges.forEach(e => {
      if (e.from === focusedId || e.to === focusedId) {
        connectedNodes.add(e.from);
        connectedNodes.add(e.to);
        targetEdges.push(e.id);
      }
    });

    // 高亮邏輯：只有滑過或點中的點與它本身的下方文字亮白，其它節點與文字均變 30% 透明度。線條不做額外高亮發光。
    data.nodes.forEach(node => {
      const isConnected = connectedNodes.has(node.id);
      nodes.update({
        id: node.id,
        color: {
          background: isConnected ? node.color.background : 'rgba(50, 50, 55, 0.3)',
          border: isConnected ? node.color.border : 'rgba(30, 30, 35, 0.15)'
        },
        font: {
          // 滑鼠滑入或點擊對應點時，下方文字顯著亮起純白，其餘不相干點變暗為 30% 透明度
          color: isConnected ? '#ffffff' : 'rgba(150, 150, 150, 0.3)'
        }
      });
    });

    // 其餘不相干線條淡化
    edges.getIds().forEach(id => {
      const isConnectedEdge = targetEdges.includes(id);
      edges.update({
        id: id,
        color: {
          color: isConnectedEdge ? 'rgba(150, 150, 150, 0.45)' : 'rgba(68, 68, 72, 0.05)'
        }
      });
    });
  }

  // 1. 滑鼠懸停事件：滑鼠滑入時，該點與其文字同步亮起，其餘點/文字退為 30% 透明底色
  network.on('hoverNode', (params) => {
    if (network.getSelectedNodes().length === 0) {
      highlightFocus(params.node);
    }
  });

  network.on('blurNode', (params) => {
    if (network.getSelectedNodes().length === 0) {
      highlightFocus(null);
    }
  });

  // 2. 點擊事件：鎖定選取高亮與側邊欄屬性面板
  network.on('selectNode', (params) => {
    const nodeId = params.nodes[0];
    highlightFocus(nodeId);

    const node = data.nodes.find(n => n.id === nodeId);
    if (node) {
      let html = `<h4>${node.label}</h4>`;
      Object.entries(node.attributes).forEach(([key, val]) => {
        html += `<p><strong>${key}：</strong>${val !== null ? val : '無'}</p>`;
      });
      infoBox.innerHTML = html;
    }
  });

  network.on('deselectNode', (params) => {
    highlightFocus(null);
    infoBox.innerHTML = '<p class="placeholder">點擊或懸停節點以查看詳細資料...</p>';
  });

  // 監聽下拉選單變化
  sizeSelect.addEventListener('change', updateVisualization);
  colorSelect.addEventListener('change', updateVisualization);

  // 預設執行首次繪製
  updateVisualization();
})();
