import React, { useRef } from 'react';
import { Alert } from 'react-native';
import { WebView } from 'react-native-webview';

const INJECTED_JAVASCRIPT = `
  document.addEventListener('contextmenu', function(e) {
    e.preventDefault();
    return false;
  });

  document.querySelectorAll('img').forEach(function(img) {
    img.setAttribute('draggable', 'false');
    img.addEventListener('dragstart', function(e) {
      e.preventDefault();
      return false;
    });
  });

  document.body.style.userSelect = 'none';
  document.body.style.webkitUserSelect = 'none';

  document.querySelectorAll('a').forEach(function(link) {
    link.addEventListener('click', function(e) {
      e.preventDefault();
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'link',
        url: this.href
      }));
    });
  });

  true;
`;

/**
 * WebView с базовой «защитой» контента на стороне страницы (инъекция JS).
 * Платформенные ограничения сохраняются: полный запрет копирования недостижим.
 */
const SecureWebView = ({ source, onLinkPress, ...props }) => {
  const webViewRef = useRef(null);

  const handleMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'link' && onLinkPress) {
        onLinkPress(data.url);
      }
    } catch (e) {
      console.error('WebView message error:', e);
    }
  };

  const handleError = () => {
    Alert.alert('Ошибка', 'Не удалось загрузить содержимое');
  };

  return (
    <WebView
      ref={webViewRef}
      source={source}
      injectedJavaScript={INJECTED_JAVASCRIPT}
      onMessage={handleMessage}
      onError={handleError}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      {...props}
    />
  );
};

export default SecureWebView;
