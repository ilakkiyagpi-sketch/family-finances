package app.familyfinances

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.speech.RecognizerIntent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * The app itself: the Family finances web app, full screen, in its own window.
 * The page talks to this shell through window.AndroidApp (see Bridge below):
 * native voice input, and keeping the home-screen widgets up to date.
 */
class MainActivity : Activity() {

    companion object {
        const val HOME = "https://ilakkiyagpi-sketch.github.io/family-finances/"
        const val ACTION_ADD = "app.familyfinances.ADD"
        private const val SPEECH = 41
        private const val PHOTO = 42
    }

    private lateinit var web: WebView
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var cameraUri: Uri? = null
    private var pageReady = false
    private var pendingAdd = false
    private val scope = MainScope()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = getColor(R.color.ground)
        window.navigationBarColor = getColor(R.color.ground)
        val night = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
        @Suppress("DEPRECATION")
        if (!night) window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.ground))
        setContentView(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            userAgentString = "$userAgentString FamilyFinancesApp/1"
        }
        web.addJavascriptInterface(Bridge(), "AndroidApp")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                if (u.toString().startsWith(HOME)) return false
                // Drive folder, Google links and anything else open in the phone's browser.
                try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: ActivityNotFoundException) {}
                return true
            }
            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                if (pendingAdd) { pendingAdd = false; openAdd() }
            }
        }
        // Bill photos: <input type="file"> in the page opens the camera or the gallery.
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                cameraUri = null
                val i = if (params.isCaptureEnabled) {
                    val dir = File(cacheDir, "photos").apply { mkdirs() }
                    dir.listFiles()?.forEach { it.delete() }
                    val f = File(dir, "bill-" + System.currentTimeMillis() + ".jpg")
                    val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
                    cameraUri = uri
                    Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri)
                        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                } else {
                    Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                }
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(i, PHOTO); true
                } catch (_: ActivityNotFoundException) {
                    fileCb = null; cb.onReceiveValue(null)
                    Toast.makeText(this@MainActivity, R.string.no_camera, Toast.LENGTH_LONG).show(); true
                }
            }
        }

        pendingAdd = intent?.action == ACTION_ADD
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(HOME + "#home")
        SummaryWork.schedule(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == ACTION_ADD) { if (pageReady) openAdd() else pendingAdd = true }
    }

    /** Opens the Add sheet and starts listening, as the quick-add widget asks. */
    private fun openAdd() {
        web.evaluateJavascript("(function(){var t=0,go=function(){if(window.FF&&FF.D&&FF.openAdd){FF.closeSheet();FF.openAdd({listen:true});}else if(t++<40){setTimeout(go,150);}};go();})()", null)
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }

    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { web.onPause(); super.onPause() }
    override fun onDestroy() { scope.cancel(); super.onDestroy() }

    /* ---------------- Sign in with Google: the phone's own account picker ---------------- */
    private fun googleSignIn(clientId: String) {
        scope.launch {
            try {
                val option = GetSignInWithGoogleOption.Builder(clientId).build()
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                val result = CredentialManager.create(this@MainActivity).getCredential(this@MainActivity, request)
                val c = result.credential
                if (c is CustomCredential && c.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val token = GoogleIdTokenCredential.createFrom(c.data).idToken
                    web.evaluateJavascript("FF.nativeGoogle(" + JSONObject.quote(token) + ")", null)
                } else {
                    web.evaluateJavascript("FF.nativeGoogle('', 'unexpected answer from Google')", null)
                }
            } catch (e: GetCredentialCancellationException) {
                web.evaluateJavascript("FF.nativeGoogle('', 'cancelled')", null)
            } catch (e: Exception) {
                web.evaluateJavascript("FF.nativeGoogle(''," + JSONObject.quote(e.message ?: e.javaClass.simpleName) + ")", null)
            }
        }
    }

    @Deprecated("Activity back handling")
    override fun onBackPressed() {
        web.evaluateJavascript("(window.FF&&FF._sheetOpen)?(FF.closeSheet(),1):0") { closed ->
            if (closed == "1") return@evaluateJavascript
            if (web.canGoBack()) web.goBack() else finish()
        }
    }

    /* ---------------- voice: Android's own speech recogniser ---------------- */
    private fun listen(lang: String) {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang.ifBlank { "en-IN" })
            putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.speak_prompt))
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        try {
            @Suppress("DEPRECATION")
            startActivityForResult(i, SPEECH)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, R.string.no_speech, Toast.LENGTH_LONG).show()
            heard("")
        }
    }

    @Deprecated("Activity results")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == PHOTO) {
            val cb = fileCb; fileCb = null
            val picked: Uri? = if (resultCode != RESULT_OK) null else data?.data ?: cameraUri
            cb?.onReceiveValue(picked?.let { arrayOf(it) })
            return
        }
        if (requestCode != SPEECH) return
        val text = if (resultCode == RESULT_OK) data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() ?: "" else ""
        heard(text)
    }

    private fun heard(text: String) {
        web.evaluateJavascript("window.FF&&FF.nativeHeard&&FF.nativeHeard(" + JSONObject.quote(text) + ")", null)
    }

    /* ---------------- what the page can call ---------------- */
    inner class Bridge {
        @JavascriptInterface fun listen(lang: String) { runOnUiThread { this@MainActivity.listen(lang) } }

        @JavascriptInterface fun googleSignIn(clientId: String) { runOnUiThread { this@MainActivity.googleSignIn(clientId) } }

        /** The page shares the sheet link and this phone's sign-in ("s:…") so the widget can read the month's totals on its own. Empty = signed out. */
        @JavascriptInterface fun connection(url: String, cred: String) {
            Store.setConnection(this@MainActivity, url, cred)
            if (url.isBlank()) Store.clearSummary(this@MainActivity)
            SummaryWork.now(this@MainActivity)
        }

        /** Something changed in the sheet (here or on another phone): refresh the widget. */
        @JavascriptInterface fun changed() { SummaryWork.now(this@MainActivity) }

        @JavascriptInterface fun version(): String = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        } catch (_: Exception) { "" }
    }
}
